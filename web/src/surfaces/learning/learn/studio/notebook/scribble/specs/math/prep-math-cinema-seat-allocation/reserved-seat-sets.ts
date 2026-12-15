import type { ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example (same as the reference): n = 3, reservedSeats = [[1,2],[1,3],[1,8],[2,6],[3,1],[3,10]] → 4.
 * The Go variant, run instrumented:
 *   sets: row 1 → {2, 3, 8}, row 2 → {6}, row 3 → {1, 10} (a new set the first time a row shows up)
 *   families starts at 2 × 3 = 6
 *   row 1: left asks seat 2 → taken ✗; right asks 6, 7, 8 → 8 taken ✗; middle asks 4–7 → free ✓
 *          → one spot free: 6 − 1 = 5
 *   row 2: left 2–5 free ✓; right asks 6 → taken ✗; middle asks 4, 5, 6 → 6 taken ✗ → 5 − 1 = 4
 *   row 3: left ✓, right ✓ (seats 1 and 10 are never asked) → continue, 4
 *   → 4. Go walks the map in random order; the subtraction is the same either way.
 */

const seats = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10'];
const hall = [
  ['', 'X', 'X', '', '', '', '', 'X', '', ''],
  ['', '', '', '', '', 'X', '', '', '', ''],
  ['X', '', '', '', '', '', '', '', '', 'X'],
];

const spec: ScribbleSpec = {
  itemId: 'prep-math-cinema-seat-allocation',
  solution: {
    approachId: 'reserved-seat-sets',
    label: 'Reserved seat sets',
    file: 'variants/reserved-seat-sets.go',
  },
  title: 'Cinema seats with a set per row',
  kicker: 'Write each booked row’s taken seats in a little set, then ask it about each spot',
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
        footer: 'This time: each booked row keeps a set of taken seats.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Bits per row, or a set per row?',
      tone: 'pink',
      body: [
        'The main way packs each booked row into one number, a bitmask, and tests a whole family spot with a single AND.',
        'This way keeps a plain [[green|set of taken seats]] for each booked row and tests a spot by asking about its four seats one at a time. Easier to read; a little more memory and work per test.',
      ],
      note: 'Sets are hash maps: a lookup is fast on average, which is the “expected” in O(r) expected.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to remember a booked row',
        cards: [
          {
            title: 'Bits per row',
            lines: ['one number per row', 'bit k on = seat k taken', 'the main way'],
            value: 'one AND',
            tone: 'blue',
            icon: 'chart',
          },
          {
            title: 'Seat sets',
            lines: ['a set of taken seats', 'ask about each seat', 'only booked rows'],
            value: 'four looks',
            tone: 'green',
            icon: 'ticket',
            wins: true,
          },
        ],
        footer: 'Here we follow the sets. Both run in O(r).',
      },
    },
    {
      id: 'blocks',
      label: 'Three family spots',
      title: 'A row has only three family spots',
      tone: 'blue',
      body: [
        'Because of the aisles, a family can only use seats [[blue|2–5]], [[purple|4–7]] or [[orange|6–9]]. Seats 1 and 10 are never useful.',
        'The left and right spots do not overlap, so an empty row fits **two** families. The middle spot overlaps both, so it only helps when an outer spot is blocked.',
      ],
      note: 'So every row starts at 2 families: 2 × 3 = 6 here. Only booked rows can lose some.',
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
      id: 'seat-sets',
      label: 'Build the sets',
      title: 'One set for each booked row',
      tone: 'orange',
      body: [
        'Read the reservations once. The first time a row shows up it gets a new, empty set; then the seat is written into that row’s set.',
        'Rows with no reservation never get a set, so a billion empty rows cost [[orange|nothing]].',
      ],
      note: 'Each pair is [row, seat]: "1,8" means row 1, seat 8.',
      scene: {
        kind: 'array',
        headline: 'Six [row, seat] pairs',
        rows: [{ label: 'pairs', values: ['1,2', '1,3', '1,8', '2,6', '3,1', '3,10'] }],
        frames: [
          {
            hint: 'Six reservations to read. No row has a set yet.',
            board: [{ label: 'sets', value: 'none yet' }],
          },
          {
            hint: 'Row 1 shows up first: a new set. Pairs 1,2 1,3 1,8 put seats 2, 3 and 8 in it.',
            marks: [{ from: 0, to: 2, tone: 'blue', style: 'fill' }],
            board: [{ label: 'row 1', value: '{2, 3, 8}', tone: 'blue' }],
          },
          {
            hint: 'Pair 2,6: a new set for row 2, holding seat 6.',
            marks: [
              { from: 0, to: 2, tone: 'faint', style: 'done' },
              { from: 3, tone: 'purple', style: 'fill' },
            ],
            board: [
              { label: 'row 1', value: '{2, 3, 8}', tone: 'blue' },
              { label: 'row 2', value: '{6}', tone: 'purple' },
            ],
          },
          {
            hint: 'Pairs 3,1 and 3,10: row 3’s set holds seats 1 and 10.',
            marks: [
              { from: 0, to: 3, tone: 'faint', style: 'done' },
              { from: 4, to: 5, tone: 'orange', style: 'fill' },
            ],
            board: [
              { label: 'row 1', value: '{2, 3, 8}', tone: 'blue' },
              { label: 'row 2', value: '{6}', tone: 'purple' },
              { label: 'row 3', value: '{1, 10}', tone: 'orange' },
            ],
            say: { text: 'three sets, one per booked row', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'ask-the-set',
      label: 'Ask the set',
      title: 'A spot is free if no seat is in the set',
      tone: 'purple',
      body: [
        'To test a spot, ask the row’s set about each of its four seats in turn. The first taken seat ends the test: [[red|blocked]].',
        'If all four answers are “not in the set”, the spot is [[green|free]]. The code tests left, then right, then middle.',
      ],
      note: 'Row 1’s set is {2, 3, 8}.',
      scene: {
        kind: 'array',
        headline: 'Row 1 against each spot',
        showIndex: false,
        rows: [
          { label: 'seat', values: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] },
          { label: 'row 1', values: hall[0]! },
        ],
        frames: [
          {
            hint: 'Row 1: seats 2, 3 and 8 are in its set.',
            marks: [
              { row: 1, from: 1, to: 2, tone: 'red', style: 'ring' },
              { row: 1, from: 7, tone: 'red', style: 'ring' },
            ],
            board: [{ label: 'set', value: '{2, 3, 8}', tone: 'orange' }],
          },
          {
            hint: 'Left spot 2–5: the very first seat asked, 2, is in the set. Stop: blocked.',
            marks: [
              { row: 0, from: 1, to: 4, tone: 'blue', style: 'bracket' },
              { row: 1, from: 1, tone: 'red', style: 'cross' },
            ],
            board: [
              { label: 'left', value: 'ask 2 → taken', tone: 'blue' },
              { label: 'result', value: 'blocked', tone: 'red' },
            ],
          },
          {
            hint: 'Right spot 6–9: seats 6 and 7 are free, but 8 is in the set. Blocked.',
            marks: [
              { row: 0, from: 5, to: 8, tone: 'orange', style: 'bracket' },
              { row: 1, from: 5, to: 6, tone: 'green', style: 'done' },
              { row: 1, from: 7, tone: 'red', style: 'cross' },
            ],
            board: [
              { label: 'right', value: 'ask 6, 7, 8 → taken', tone: 'orange' },
              { label: 'result', value: 'blocked', tone: 'red' },
            ],
          },
          {
            hint: 'Middle spot 4–7: seats 4, 5, 6 and 7 are all missing from the set. Free!',
            marks: [
              { row: 0, from: 3, to: 6, tone: 'purple', style: 'bracket' },
              { row: 1, from: 3, to: 6, tone: 'green', style: 'done' },
            ],
            board: [
              { label: 'middle', value: 'ask 4, 5, 6, 7', tone: 'purple' },
              { label: 'result', value: 'free', tone: 'green' },
            ],
            say: { text: 'row 1 can still seat one family', tone: 'green' },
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
        'For each set: if left and right are both free, the row still seats 2 (lose nothing). If any one spot is free, it seats 1 (lose 1). If none is free, it seats 0 (lose 2).',
      ],
      note: 'Go visits the sets in random map order; the total comes out the same.',
      scene: {
        kind: 'grid',
        headline: 'Start at 2 × 3 = 6',
        colLabels: seats,
        rowLabels: ['r1', 'r2', 'r3'],
        cells: hall,
        gaps: { cols: [2, 6] },
        frames: [
          {
            hint: 'Every row is assumed to seat 2 families: families = 2 × 3 = 6.',
            board: [{ label: 'families', value: '6', tone: 'pink' }],
          },
          {
            hint: 'Row 1 {2, 3, 8}: left and right blocked, middle free. One family: 6 − 1 = 5.',
            marks: [
              { r: 0, c: 3, c2: 6, tone: 'purple', style: 'fill' },
              { r: 0, c: 1, c2: 2, tone: 'red', style: 'ring' },
              { r: 0, c: 7, tone: 'red', style: 'ring' },
            ],
            board: [
              { label: 'left', value: 'blocked', tone: 'red' },
              { label: 'right', value: 'blocked', tone: 'red' },
              { label: 'middle', value: 'free', tone: 'green' },
            ],
            say: { text: 'families: 6 − 1 = 5', tone: 'pink' },
          },
          {
            hint: 'Row 2 {6}: left free; right and middle both hit seat 6. One family: 5 − 1 = 4.',
            marks: [
              { r: 1, c: 1, c2: 4, tone: 'blue', style: 'fill' },
              { r: 1, c: 5, tone: 'red', style: 'ring' },
            ],
            board: [
              { label: 'left', value: 'free', tone: 'green' },
              { label: 'right', value: 'blocked', tone: 'red' },
              { label: 'middle', value: 'blocked', tone: 'red' },
            ],
            say: { text: 'families: 5 − 1 = 4', tone: 'pink' },
          },
          {
            hint: 'Row 3 {1, 10}: no spot asks about seats 1 or 10. Left and right free: lose nothing.',
            marks: [
              { r: 2, c: 1, c2: 4, tone: 'blue', style: 'fill' },
              { r: 2, c: 5, c2: 8, tone: 'orange', style: 'fill' },
            ],
            board: [
              { label: 'left', value: 'free', tone: 'green' },
              { label: 'right', value: 'free', tone: 'green' },
              { label: 'families', value: '4', tone: 'pink' },
            ],
            say: { text: 'all booked rows fixed: families = 4', tone: 'pink' },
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
        'A row whose set held 3, 5 and 8 would block all three spots and lose both families: families − 2.',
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
        'rows maps each booked row to its set of taken seats. available asks a set about a spot’s four seats, and each row’s three answers decide what it loses.',
      ],
      note: 'continue is the “lose nothing” case.',
      scene: {
        kind: 'code',
        code: 'func maxNumberOfFamilies(n int, reservedSeats [][]int) int {\n\trows := map[int]map[int]bool{}\n\tfor _, reservation := range reservedSeats {\n\t\trow := reservation[0]\n\t\tif rows[row] == nil {\n\t\t\trows[row] = map[int]bool{}\n\t\t}\n\t\trows[row][reservation[1]] = true\n\t}\n\tavailable := func(seats map[int]bool, group []int) bool {\n\t\tfor _, seat := range group {\n\t\t\tif seats[seat] {\n\t\t\t\treturn false\n\t\t\t}\n\t\t}\n\t\treturn true\n\t}\n\tfamilies := 2 * n\n\tfor _, seats := range rows {\n\t\tleft := available(seats, []int{2, 3, 4, 5})\n\t\tright := available(seats, []int{6, 7, 8, 9})\n\t\tmiddle := available(seats, []int{4, 5, 6, 7})\n\t\tif left && right {\n\t\t\tcontinue\n\t\t}\n\t\tif left || right || middle {\n\t\t\tfamilies--\n\t\t} else {\n\t\t\tfamilies -= 2\n\t\t}\n\t}\n\treturn families\n}\n',
        notes: [
          {
            match: 'rows := map[int]map[int]bool{}',
            note: 'a set of taken seats per booked row',
            tone: 'orange',
            role: 'setup',
            why: 'Only booked rows get a set, so a billion empty rows cost nothing to store.',
          },
          {
            match: 'for _, reservation := range reservedSeats',
            note: 'each booked seat, once',
            tone: 'orange',
            role: 'loop',
            why: 'One pass files every [row, seat] pair into its row’s set.',
          },
          {
            match: 'row := reservation[0]',
            note: 'which row: 1, 1, 1, 2, 3, 3',
            tone: 'orange',
            role: 'lookup',
            why: 'The first number of each pair names the row whose set gets the seat.',
          },
          {
            match: 'if rows[row] == nil',
            note: 'first time this row shows up',
            tone: 'teal',
            role: 'guard',
            why: 'Writing into a missing inner map would crash, so each row’s set is made on first use.',
          },
          {
            match: 'rows[row] = map[int]bool{}',
            note: 'give it a new, empty set',
            tone: 'teal',
            role: 'store',
            why: 'A fresh set per row keeps row 1’s seats apart from row 2’s.',
          },
          {
            match: 'rows[row][reservation[1]] = true',
            note: 'write the seat into its row’s set',
            tone: 'orange',
            role: 'store',
            why: 'After this, “is seat 8 taken in row 1?” is one set lookup: row 1 ends up as {2, 3, 8}.',
          },
          {
            match: 'available := func(seats map[int]bool, group []int) bool',
            note: 'is a 4-seat spot free?',
            tone: 'blue',
            role: 'setup',
            why: 'Left, right and middle all ask the same question, so one small helper answers all three.',
          },
          {
            match: 'for _, seat := range group',
            note: 'ask each of the 4 seats',
            tone: 'blue',
            role: 'loop',
            why: 'A family needs all four seats, so every one is checked against the set.',
          },
          {
            match: 'if seats[seat]',
            note: 'is this seat in the set?',
            tone: 'red',
            role: 'lookup',
            why: 'A set lookup replaces the bit mask of the reference: same answer, a little more memory per row.',
          },
          {
            match: 'return false',
            note: 'one taken seat blocks the spot',
            tone: 'red',
            role: 'result',
            why: 'Seat 2 taken in row 1 is enough to rule out the left spot.',
          },
          {
            match: 'return true',
            note: 'all 4 seats free: the spot fits',
            tone: 'blue',
            role: 'result',
            why: 'No seat of the group is in the set, so a family fits: row 1’s middle 4–7 and row 2’s left 2–5 come back true.',
          },
          {
            match: 'families := 2 * n',
            note: 'every row seats 2: 2 × 3 = 6',
            tone: 'pink',
            role: 'setup',
            why: 'An empty row fits two families, so start from the best case and only take away for booked rows.',
          },
          {
            match: 'for _, seats := range rows',
            note: 'only the booked rows',
            tone: 'green',
            role: 'loop',
            why: 'Rows with no bookings keep their 2 families, so they never need visiting.',
          },
          {
            match: 'left := available(seats, []int{2, 3, 4, 5})',
            note: 'seats 2–5 free?',
            tone: 'blue',
            role: 'recurse',
            why: 'The left spot uses seats 2–5; seats 1 and 10 never matter.',
          },
          {
            match: 'right := available(seats, []int{6, 7, 8, 9})',
            note: 'seats 6–9 free?',
            tone: 'orange',
            role: 'recurse',
            why: 'The right spot mirrors the left one on the other side of the aisle.',
          },
          {
            match: 'middle := available(seats, []int{4, 5, 6, 7})',
            note: 'seats 4–7 free?',
            tone: 'purple',
            role: 'recurse',
            why: 'The middle spot sits two and two across the aisle, the only split allowed.',
          },
          {
            match: 'if left && right',
            note: 'still 2 families (row 3)',
            tone: 'green',
            role: 'branch',
            why: 'Row 3 booked only seats 1 and 10, so it loses nothing.',
          },
          {
            match: 'continue',
            note: 'lose nothing: next row',
            tone: 'green',
            role: 'guard',
            why: 'Both outer spots are free, so the 2 counted for this row stand.',
          },
          {
            match: 'if left || right || middle',
            note: 'at least one spot free?',
            tone: 'pink',
            role: 'branch',
            why: 'Left and right are not both free, and the middle shares seats with each, so no two spots fit together: one free spot seats 1.',
          },
          {
            match: 'families--',
            note: 'one spot free: rows 1 and 2',
            tone: 'pink',
            role: 'update',
            why: 'The row was counted as 2 but seats only 1: 6 → 5 → 4.',
          },
          {
            match: 'families -= 2',
            note: 'no spot free: lose both',
            tone: 'red',
            role: 'update',
            why: 'Every spot is blocked, so both families counted for this row are taken back.',
          },
          {
            match: 'return families',
            note: 'families seated: 4',
            tone: 'green',
            role: 'result',
            why: 'Start at 6; rows 1 and 2 each lose one and row 3 loses none, so 4 families fit.',
          },
        ],
        cost: {
          time: 'one pass over the reservations → O(r) expected',
          space: 'a set of seats per booked row → O(r)',
        },
      },
    },
  ],
};

export default spec;
