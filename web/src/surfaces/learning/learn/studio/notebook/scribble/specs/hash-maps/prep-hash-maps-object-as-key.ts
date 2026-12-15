import type { ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example:
 *   students = [{1, Al}, {2, Bo}, {4, Di}, {2, Bo}]
 *   grades   = [{{1, Al}, 90}, {{2, Bo}, 80}, {{2, Cy}, 70}]
 *   → [{{1, Al}, 90}, {{2, Bo}, 80}, {{2, Bo}, 80}]
 * Trace from the catalog solution (instrumented):
 *   put (1, Al) → 90, put (2, Bo) → 80, put (2, Cy) → 70: three separate keys.
 *   look (1, Al) → 90 ✓, (2, Bo) → 80 ✓, (4, Di) → missing, skip, (2, Bo) → 80 ✓.
 * The trap (keyed by ID only): {1: 90, 2: 70}, since Cy's 70 overwrites Bo's 80,
 * so Bo would get 70 twice and Di nothing.
 */

const keys = ['1·Al', '2·Bo', '2·Cy'];
const grades = [90, 80, 70];
const students = ['1·Al', '2·Bo', '4·Di', '2·Bo'];

const spec: ScribbleSpec = {
  itemId: 'prep-hash-maps-object-as-key',
  title: 'How Object as Key works',
  kicker: 'A class list, a pile of grade slips, and two kids who share number 2',
  steps: [
    {
      id: 'story',
      label: 'The grade slips',
      title: 'Give each student their grade',
      tone: 'teal',
      body: [
        'A teacher has a **class list**: 1·Al, 2·Bo, 4·Di, and 2·Bo again (Bo was written twice). Each student is a little card with a number **and** a name.',
        'She also has three **grade slips**: 1·Al got 90, 2·Bo got 80, 2·Cy got 70. For each name on the list, in list order, write down the student with their grade, only when a slip matches **both** the number and the name.',
      ],
      note: 'Bo and Cy both carry number 2. That mix-up is the whole puzzle.',
      scene: {
        kind: 'story',
        headline: 'Match every list card to its slip',
        props: [
          { icon: 'scroll', label: 'Class list', sub: 'Al, Bo, Di, Bo', tone: 'blue', badge: '4' },
          { icon: 'envelope', label: 'Grade slips', sub: '90, 80, 70', tone: 'orange', badge: '3' },
          { icon: 'book', label: 'Report', sub: 'student + grade', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 2, label: 'match', tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'Di has no slip, so Di gets no line in the report.',
      },
    },
    {
      id: 'trap',
      label: 'Number only?',
      title: 'Filing slips by number goes wrong',
      tone: 'red',
      body: [
        'A quick idea: file the slips in a map by the student’s **number** only. Slip 1 goes in drawer 1, slip 2·Bo goes in drawer 2…',
        'Then the 2·Cy slip arrives. It also says 2, so it lands in drawer 2 and [[red|overwrites]] Bo’s 80 with 70.',
      ],
      note: 'One drawer can hold only one grade. Two different students fought over drawer 2.',
      scene: {
        kind: 'array',
        headline: 'Drawers labelled by number only',
        showIndex: false,
        rows: [
          { label: 'drawer', values: [1, 2] },
          { label: 'grade', values: ['', ''] },
        ],
        frames: [
          {
            hint: 'Two drawers, 1 and 2, both empty.',
          },
          {
            hint: '1·Al got 90 → drawer 1. 2·Bo got 80 → drawer 2.',
            values: [
              [1, 2],
              [90, 80],
            ],
            board: [{ label: 'slips', value: '2 of 3' }],
          },
          {
            hint: '2·Cy got 70. Drawer 2 again! Bo’s 80 is crossed out and replaced by 70.',
            values: [
              [1, 2],
              [90, 70],
            ],
            marks: [{ row: 1, from: 1, tone: 'red', style: 'ring' }],
            board: [
              { label: 'slips', value: '3 of 3' },
              { label: 'Bo would get', value: '70 ✗', tone: 'red' },
            ],
            say: { text: 'Bo really got 80. The 70 was Cy’s.', tone: 'red' },
          },
        ],
      },
    },
    {
      id: 'whole-card',
      label: 'Use the whole card',
      title: 'Label each drawer with the whole card',
      tone: 'purple',
      body: [
        'The fix: label each drawer with the **whole** student card, number and name together. Then 2·Bo and 2·Cy get [[purple|two different drawers]].',
        'Go lets you do this directly. A small struct like Student{ID, Name} can be a map key as it is.',
      ],
      scene: {
        kind: 'cards',
        headline: 'What goes on the drawer label?',
        cards: [
          {
            title: 'Number only',
            lines: ['2·Bo and 2·Cy', 'share drawer 2', 'last slip wins'],
            value: 'Bo: 70 ✗',
            tone: 'red',
            icon: 'lock',
          },
          {
            title: 'Whole card',
            lines: ['2·Bo has a drawer', '2·Cy has another', 'nothing overwritten'],
            value: 'Bo: 80 ✓',
            tone: 'green',
            icon: 'key',
            wins: true,
          },
        ],
        footer: 'In Go: map[Student]int, keyed by the whole struct.',
      },
    },
    {
      id: 'compare',
      label: 'How keys match',
      title: 'Cards match only if every part matches',
      tone: 'orange',
      body: [
        'When Go looks up a struct key, it checks **every field**. The numbers must be equal **and** the names must be equal.',
        '2·Bo and 2·Cy have the same number, but the names differ. So they are [[orange|different keys]], and each keeps its own grade.',
      ],
      note: 'This works for structs whose fields can all be compared with ==, like int and string.',
      scene: {
        kind: 'array',
        headline: 'Field by field: Bo’s card vs Cy’s card',
        showIndex: false,
        rows: [
          { label: 'Bo’s card', values: [2, 'Bo'] },
          { label: 'Cy’s card', values: [2, 'Cy'] },
        ],
        frames: [
          {
            hint: 'ID: 2 and 2. Same so far.',
            marks: [
              { row: 0, from: 0, tone: 'green', style: 'fill' },
              { row: 1, from: 0, tone: 'green', style: 'fill' },
            ],
            links: [{ from: [0, 0], to: [1, 0], tone: 'green', label: '=' }],
          },
          {
            hint: 'Name: Bo and Cy. Different! So the two cards are different keys.',
            marks: [
              { row: 0, from: 0, tone: 'green', style: 'fill' },
              { row: 1, from: 0, tone: 'green', style: 'fill' },
              { row: 0, from: 1, tone: 'red', style: 'ring' },
              { row: 1, from: 1, tone: 'red', style: 'ring' },
            ],
            links: [{ from: [0, 1], to: [1, 1], tone: 'red', label: '≠' }],
            say: { text: 'one field differs → not the same key', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'file',
      label: 'File the slips',
      title: 'File every slip under its whole card',
      tone: 'blue',
      body: [
        'Walk the grade slips once. Each slip goes into the drawer labelled with its whole card: **gradeOf[card] = grade**.',
        'Three slips, three different cards, three drawers. Bo’s 80 is safe this time.',
      ],
      note: 'If two slips had the very same card, the later one would replace the earlier one.',
      scene: {
        kind: 'array',
        headline: 'The gradeOf map: whole card → grade',
        showIndex: false,
        rows: [
          { label: 'card', values: ['', '', ''] },
          { label: 'grade', values: ['', '', ''] },
        ],
        frames: [
          {
            hint: 'An empty map.',
          },
          {
            hint: 'Slip 1: 1·Al got 90. New drawer for 1·Al.',
            values: [
              ['1·Al', '', ''],
              [90, '', ''],
            ],
            marks: [{ row: 1, from: 0, tone: 'blue', style: 'fill' }],
          },
          {
            hint: 'Slip 2: 2·Bo got 80. New drawer for 2·Bo.',
            values: [
              ['1·Al', '2·Bo', ''],
              [90, 80, ''],
            ],
            marks: [{ row: 1, from: 1, tone: 'blue', style: 'fill' }],
          },
          {
            hint: 'Slip 3: 2·Cy got 70. Not the same card as 2·Bo, so it gets its own drawer.',
            values: [keys, grades],
            marks: [
              { row: 1, from: 2, tone: 'blue', style: 'fill' },
              { row: 1, from: 1, tone: 'green', style: 'ring' },
            ],
            board: [{ label: 'drawers', value: '3' }],
            say: { text: 'Bo still has 80 ✓', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'lookup',
      label: 'Read the class list',
      title: 'Look up each card on the list',
      tone: 'green',
      body: [
        'Now walk the class list in order. For each card, open the drawer with that exact card on it.',
        'Found? Add a line to the report: the card and its grade. [[red|No drawer]]? Skip that card.',
      ],
      note: 'The list has Bo twice, so Bo gets two lines. The map is only read, never changed.',
      scene: {
        kind: 'array',
        headline: 'Class list → gradeOf drawers',
        showIndex: false,
        rows: [
          { label: 'class list', values: students },
          { label: 'card', values: keys },
          { label: 'grade', values: grades },
        ],
        frames: [
          {
            hint: 'Four cards on the list, three drawers in the map. Report is empty.',
            board: [{ label: 'report', value: '0 lines' }],
          },
          {
            hint: '1·Al: there is a 1·Al drawer, grade 90. Add it.',
            pointers: [{ row: 0, at: 0, label: 's', tone: 'green' }],
            links: [{ from: [0, 0], to: [1, 0], tone: 'green' }],
            marks: [{ row: 2, from: 0, tone: 'green', style: 'ring' }],
            board: [{ label: 'report', value: '1 line' }],
          },
          {
            hint: '2·Bo: the 2·Bo drawer holds 80. Add it. The 2·Cy drawer is not touched.',
            pointers: [{ row: 0, at: 1, label: 's', tone: 'green' }],
            links: [{ from: [0, 1], to: [1, 1], tone: 'green' }],
            marks: [
              { row: 2, from: 1, tone: 'green', style: 'ring' },
              { row: 1, from: 2, tone: 'faint', style: 'fill' },
            ],
            board: [{ label: 'report', value: '2 lines' }],
          },
          {
            hint: '4·Di: no drawer has 4·Di on it. Skip, no line for Di.',
            pointers: [{ row: 0, at: 2, label: 's', tone: 'red' }],
            marks: [{ row: 0, from: 2, tone: 'red', style: 'cross' }],
            board: [{ label: 'report', value: '2 lines' }],
            say: { text: 'ok is false: nothing to add', tone: 'red' },
          },
          {
            hint: '2·Bo again: same drawer, 80 again. Add a second line for Bo.',
            pointers: [{ row: 0, at: 3, label: 's', tone: 'green' }],
            links: [{ from: [0, 3], to: [1, 1], tone: 'green' }],
            marks: [
              { row: 2, from: 1, tone: 'green', style: 'ring' },
              { row: 0, from: 2, tone: 'faint', style: 'cross' },
            ],
            board: [{ label: 'report', value: '3 lines', tone: 'green' }],
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Three lines in the report',
      tone: 'pink',
      body: [
        'The report reads: 1·Al **90**, 2·Bo **80**, 2·Bo **80**. Same order as the class list, with Di left out.',
        'Cy’s 70 never reaches Bo, because Bo’s card and Cy’s card are [[pink|different keys]].',
      ],
      note: 'Answer: [{1 Al} 90, {2 Bo} 80, {2 Bo} 80].',
      scene: {
        kind: 'array',
        headline: 'The report',
        showIndex: false,
        rows: [
          { label: 'student', values: ['1·Al', '2·Bo', '2·Bo'] },
          { label: 'grade', values: [90, 80, 80] },
        ],
        frames: [
          {
            hint: 'Every line matches both the number and the name on a slip.',
            marks: [{ row: 1, from: 0, to: 2, tone: 'green', style: 'fill' }],
            board: [
              { label: 'lines', value: '3' },
              { label: 'skipped', value: '4·Di', tone: 'red' },
            ],
            say: { text: 'whole card as the key → no mix-ups ✓', tone: 'green' },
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
        'gradeOf is the wall of drawers, labelled by whole Student cards. The first loop files the slips. The second loop walks the class list and opens drawers.',
      ],
      note: 'Go compares a struct key field by field, so no glued-together string key is needed.',
      scene: {
        kind: 'code',
        code: 'type Student struct {\n\tID   int\n\tName string\n}\n\ntype Graded struct {\n\tStudent Student\n\tGrade   int\n}\n\nfunc objectAsKey(students []Student, grades []Graded) []Graded {\n\tgradeOf := make(map[Student]int, len(grades))\n\tfor _, row := range grades {\n\t\tgradeOf[row.Student] = row.Grade\n\t}\n\tresult := make([]Graded, 0, len(students))\n\tfor _, s := range students {\n\t\tif grade, ok := gradeOf[s]; ok {\n\t\t\tresult = append(result, Graded{Student: s, Grade: grade})\n\t\t}\n\t}\n\treturn result\n}\n',
        notes: [
          {
            match: 'type Student struct',
            note: 'the student card: number + name',
            tone: 'purple',
            role: 'setup',
            why: 'A struct of comparable fields can be a map key; two cards match only if ID and Name both match.',
          },
          {
            match: 'gradeOf := make(map[Student]int, len(grades))',
            note: 'drawers labelled by whole cards',
            tone: 'blue',
            role: 'setup',
            why: 'Keying by the whole card gives 2·Bo and 2·Cy separate drawers, so no slip overwrites another.',
          },
          {
            match: 'for _, row := range grades',
            note: 'each grade slip once',
            tone: 'blue',
            role: 'loop',
            why: 'All slips are filed first, so every later lookup is instant.',
          },
          {
            match: 'gradeOf[row.Student] = row.Grade',
            note: 'file each slip in its drawer',
            tone: 'blue',
            role: 'store',
            why: "2·Cy's 70 lands in its own drawer — Bo's 80 stays safe.",
          },
          {
            match: 'result := make([]Graded, 0, len(students))',
            note: 'an empty report, room for every card',
            tone: 'green',
            role: 'setup',
            why: 'Each list card gives at most one report line, so that much room is reserved up front.',
          },
          {
            match: 'for _, s := range students',
            note: 'walk the class list in order',
            tone: 'green',
            role: 'loop',
            why: 'The report follows the class list order, so Bo appears twice, just as listed.',
          },
          {
            match: 'if grade, ok := gradeOf[s]; ok',
            note: 'drawer with this exact card?',
            tone: 'orange',
            role: 'lookup',
            why: 'ok tells "no drawer" apart from a real grade; 4·Di has no slip, so Di gets no line.',
          },
          {
            match: 'result = append(result, Graded{Student: s, Grade: grade})',
            note: 'add a report line',
            tone: 'green',
            role: 'push',
            why: 'Each line pairs the exact card with its own grade: 1·Al 90, 2·Bo 80, 2·Bo 80.',
          },
          {
            match: 'return result',
            note: 'three lines in the report',
            tone: 'green',
            role: 'result',
            why: 'Every line matches both number and name on a slip — no mix-ups.',
          },
        ],
        cost: {
          time: 'one pass over grades + one over students → O(g + s)',
          space: 'the map holds one drawer per card → O(g)',
        },
      },
    },
  ],
};

export default spec;
