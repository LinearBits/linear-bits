import type { ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example (the reference's):
 *   students = [{1, Al}, {2, Bo}, {4, Di}, {2, Bo}]
 *   grades   = [{{1, Al}, 90}, {{2, Bo}, 80}, {{2, Cy}, 70}]
 *   → [{{1, Al}, 90}, {{2, Bo}, 80}, {{2, Bo}, 80}]
 * Trace of the requested-set variant (instrumented Go):
 *   requested: add 1·Al (1), 2·Bo (2), 4·Di (3), 2·Bo again (still 3).
 *   slips: 1·Al wanted → gradeOf 90; 2·Bo wanted → 80; 2·Cy not wanted → skipped.
 *   list: 1·Al → 90 ✓, 2·Bo → 80 ✓, 4·Di → no entry, skip, 2·Bo → 80 ✓.
 * gradeOf ends with 2 entries (the reference's map has 3: it also files 2·Cy).
 */

const students = ['1·Al', '2·Bo', '4·Di', '2·Bo'];
const wanted = ['1·Al', '2·Bo', '4·Di'];

const spec: ScribbleSpec = {
  itemId: 'prep-hash-maps-object-as-key',
  solution: {
    approachId: 'requested-key-set',
    label: 'Requested key set',
    file: 'variants/requested-key-set.go',
  },
  title: 'Object as Key with a wanted list',
  kicker: 'Note who is on the class list first, and only file the slips you will need',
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
        footer: 'This time: note who is wanted before filing any slip.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'File every slip, or only wanted ones?',
      tone: 'pink',
      body: [
        'The main way files **every** slip in a drawer labelled with its whole card, number and name together, then reads the class list.',
        'This way first writes a [[purple|wanted list]] of the cards on the class list. Then it files only the slips for wanted cards and bins the rest. The drawers never hold a student nobody asked about.',
      ],
      note: 'One extra walk over the class list buys a smaller map: at most one drawer per student on the list, however many slips there are.',
      scene: {
        kind: 'cards',
        headline: 'Which slips get a drawer?',
        cards: [
          {
            title: 'Every slip',
            lines: ['a drawer per slip card', 'then read the class list', 'the main way'],
            value: 'g drawers',
            tone: 'blue',
            icon: 'envelope',
          },
          {
            title: 'Wanted only',
            lines: ['note the list’s cards', 'file only their slips', 'bin the others'],
            value: '≤ s drawers',
            tone: 'green',
            icon: 'scroll',
            wins: true,
          },
        ],
        footer: 'Here we follow the wanted list. g = slips, s = list cards.',
      },
    },
    {
      id: 'wanted',
      label: 'The wanted list',
      title: 'Note every card on the class list',
      tone: 'purple',
      body: [
        'Walk the class list once and put each **whole card** into a set called [[purple|requested]]. A set keeps one copy of each card.',
        'So the second 2·Bo adds nothing new: 2·Bo is already wanted.',
      ],
      note: 'The key is the whole card: 2·Bo and 2·Cy share a number but are different keys, because the names differ.',
      scene: {
        kind: 'array',
        headline: 'Class list → requested set',
        showIndex: false,
        rows: [
          { label: 'class list', values: students },
          { label: 'requested', values: ['', '', ''] },
        ],
        frames: [
          {
            hint: 'Four cards on the class list. The requested set is empty.',
            board: [{ label: 'requested', value: '0 cards' }],
          },
          {
            hint: '1·Al and 2·Bo are new: both go into the set.',
            values: [students, ['1·Al', '2·Bo', '']],
            pointers: [{ row: 0, at: 1, label: 's', tone: 'purple' }],
            marks: [{ row: 1, from: 0, to: 1, tone: 'purple', style: 'fill' }],
            board: [{ label: 'requested', value: '2 cards' }],
          },
          {
            hint: '4·Di is new too: it goes in. (No slip has Di, but the set does not know that yet.)',
            values: [students, wanted],
            pointers: [{ row: 0, at: 2, label: 's', tone: 'purple' }],
            marks: [{ row: 1, from: 2, tone: 'purple', style: 'fill' }],
            board: [{ label: 'requested', value: '3 cards' }],
          },
          {
            hint: '2·Bo again: already in the set. Nothing new to add.',
            pointers: [{ row: 0, at: 3, label: 's', tone: 'purple' }],
            links: [{ from: [0, 3], to: [1, 1], tone: 'purple', label: 'same' }],
            marks: [{ row: 1, from: 1, tone: 'purple', style: 'ring' }],
            board: [{ label: 'requested', value: '3 cards', tone: 'purple' }],
            say: { text: 'a set holds each card once', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'file',
      label: 'File wanted slips',
      title: 'File a slip only if its card is wanted',
      tone: 'blue',
      body: [
        'Now read the grade slips. For each one, ask the set: is this **exact** card wanted? If yes, file the grade under that card in [[blue|gradeOf]]. If not, bin the slip.',
        '2·Cy has the same number as Bo, but not the same name, so 2·Cy is [[red|not wanted]].',
      ],
      note: 'If one wanted card had two slips, the later slip would replace the earlier one.',
      scene: {
        kind: 'array',
        headline: 'gradeOf: wanted card → grade',
        showIndex: false,
        rows: [
          { label: 'wanted', values: wanted },
          { label: 'gradeOf', values: ['', '', ''] },
        ],
        frames: [
          {
            hint: 'Three wanted cards. gradeOf has no entries yet.',
            board: [{ label: 'slips left', value: '3' }],
          },
          {
            hint: 'Slip 1·Al got 90. 1·Al is wanted: file 90 under 1·Al.',
            values: [wanted, [90, '', '']],
            marks: [
              { row: 0, from: 0, tone: 'green', style: 'ring' },
              { row: 1, from: 0, tone: 'blue', style: 'fill' },
            ],
            board: [{ label: 'slip', value: '1·Al got 90', tone: 'blue' }],
          },
          {
            hint: 'Slip 2·Bo got 80. 2·Bo is wanted: file 80 under 2·Bo.',
            values: [wanted, [90, 80, '']],
            marks: [
              { row: 0, from: 1, tone: 'green', style: 'ring' },
              { row: 1, from: 1, tone: 'blue', style: 'fill' },
            ],
            board: [{ label: 'slip', value: '2·Bo got 80', tone: 'blue' }],
          },
          {
            hint: 'Slip 2·Cy got 70. No card in the set matches both the 2 and the name Cy. Bin it.',
            marks: [{ row: 1, from: 0, to: 1, tone: 'blue', style: 'fill' }],
            board: [
              { label: 'slip', value: '2·Cy got 70', tone: 'red' },
              { label: 'wanted?', value: 'no: binned', tone: 'red' },
            ],
            say: { text: 'Bo’s 80 is never in danger', tone: 'green' },
          },
          {
            hint: 'No slip had 4·Di, so 4·Di has no entry. gradeOf holds just 2 grades.',
            marks: [
              { row: 1, from: 0, to: 1, tone: 'blue', style: 'fill' },
              { row: 1, from: 2, tone: 'red', style: 'cross' },
            ],
            board: [{ label: 'entries', value: '2', tone: 'blue' }],
          },
        ],
      },
    },
    {
      id: 'lookup',
      label: 'Read the class list',
      title: 'Walk the list again, in its order',
      tone: 'green',
      body: [
        'Walk the class list a second time, in order. For each card, look it up in gradeOf.',
        'Found? Add a line to the report: the card and its grade. [[red|No entry]]? Skip that card. A card listed twice gets a line each time.',
      ],
      note: 'The set only decided which slips to keep. The report order comes from the class list.',
      scene: {
        kind: 'array',
        headline: 'Class list → gradeOf',
        showIndex: false,
        rows: [
          { label: 'class list', values: students },
          { label: 'card', values: ['1·Al', '2·Bo'] },
          { label: 'grade', values: [90, 80] },
        ],
        frames: [
          {
            hint: 'Four cards on the list, two entries in gradeOf. The report is empty.',
            board: [{ label: 'report', value: '0 lines' }],
          },
          {
            hint: '1·Al: gradeOf has 90 for 1·Al. Add it.',
            pointers: [{ row: 0, at: 0, label: 's', tone: 'green' }],
            links: [{ from: [0, 0], to: [1, 0], tone: 'green' }],
            marks: [{ row: 2, from: 0, tone: 'green', style: 'ring' }],
            board: [{ label: 'report', value: '1 line' }],
          },
          {
            hint: '2·Bo: gradeOf has 80 for 2·Bo. Add it.',
            pointers: [{ row: 0, at: 1, label: 's', tone: 'green' }],
            links: [{ from: [0, 1], to: [1, 1], tone: 'green' }],
            marks: [{ row: 2, from: 1, tone: 'green', style: 'ring' }],
            board: [{ label: 'report', value: '2 lines' }],
          },
          {
            hint: '4·Di: wanted, but no slip ever came. ok is false: skip.',
            pointers: [{ row: 0, at: 2, label: 's', tone: 'red' }],
            marks: [{ row: 0, from: 2, tone: 'red', style: 'cross' }],
            board: [{ label: 'report', value: '2 lines' }],
          },
          {
            hint: '2·Bo again: the same entry, 80 again. Add a second line for Bo.',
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
        'Cy’s slip was binned at the door, because no student on the list had [[pink|that whole card]].',
      ],
      note: 'Answer: [{1 Al} 90, {2 Bo} 80, {2 Bo} 80], the same as the main way.',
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
              { label: 'binned', value: '2·Cy’s slip', tone: 'red' },
            ],
            say: { text: 'wanted cards only, whole card as the key ✓', tone: 'green' },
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
        'requested is the wanted list, keyed by whole Student cards. The second loop files only wanted slips into gradeOf. The last loop walks the class list and adds a line for every card with an entry.',
      ],
      note: 'Go compares a struct key field by field, so 2·Bo and 2·Cy are different keys with no extra work.',
      scene: {
        kind: 'code',
        code: 'type Student struct {\n\tID   int\n\tName string\n}\n\ntype Graded struct {\n\tStudent Student\n\tGrade   int\n}\n\nfunc objectAsKey(students []Student, grades []Graded) []Graded {\n\trequested := make(map[Student]bool, len(students))\n\tfor _, student := range students {\n\t\trequested[student] = true\n\t}\n\tgradeOf := make(map[Student]int, len(requested))\n\tfor _, row := range grades {\n\t\tif requested[row.Student] {\n\t\t\tgradeOf[row.Student] = row.Grade\n\t\t}\n\t}\n\tresult := make([]Graded, 0, len(students))\n\tfor _, student := range students {\n\t\tif grade, ok := gradeOf[student]; ok {\n\t\t\tresult = append(result, Graded{Student: student, Grade: grade})\n\t\t}\n\t}\n\treturn result\n}\n',
        notes: [
          {
            match: 'type Student struct {',
            note: 'the student card: number + name',
            tone: 'purple',
            role: 'setup',
            why: 'A struct of comparable fields can be a map key as a whole, so 2·Bo and 2·Cy are different keys.',
          },
          {
            match: 'requested := make(map[Student]bool',
            note: 'the wanted list, keyed by whole cards',
            tone: 'purple',
            role: 'setup',
            why: 'This method first notes which cards are wanted, so slips for other students are never filed.',
          },
          {
            match: 'for _, student := range students',
            note: 'each card on the list',
            tone: 'blue',
            role: 'loop',
            why: 'One pass over the wanted list builds the set.',
          },
          {
            match: 'requested[student] = true',
            note: 'note every card on the list',
            tone: 'purple',
            role: 'store',
            why: 'The second 2·Bo writes the same key again, so the set stays at 3 cards.',
          },
          {
            match: 'gradeOf := make(map[Student]int, len(requested))',
            note: 'grades, only for wanted cards',
            tone: 'green',
            role: 'setup',
            why: 'Sized by the wanted set, since no other card will be filed here.',
          },
          {
            match: 'for _, row := range grades',
            note: 'each grade slip',
            tone: 'blue',
            role: 'loop',
            why: 'One pass over the slips files the ones that matter.',
          },
          {
            match: 'if requested[row.Student] {',
            note: 'is this slip’s card wanted?',
            tone: 'orange',
            role: 'lookup',
            why: 'The whole card must match: 2·Cy is not on the list, so its 70 is skipped and the map keeps 2 entries.',
          },
          {
            match: 'gradeOf[row.Student] = row.Grade',
            note: 'yes: file its grade',
            tone: 'green',
            role: 'store',
            why: '1·Al gets 90 and 2·Bo gets 80.',
          },
          {
            match: 'result := make([]Graded, 0, len(students))',
            note: 'the report, in list order',
            tone: 'green',
            role: 'setup',
            why: 'The report follows the wanted list, so it has at most one line per list entry.',
          },
          {
            match: 'for _, student := range students',
            note: 'walk the wanted list again',
            tone: 'blue',
            role: 'loop',
            why: 'Walking the list (not the map) keeps its order and repeats 2·Bo twice.',
          },
          {
            match: 'if grade, ok := gradeOf[student]; ok {',
            note: 'a grade for this exact card?',
            tone: 'orange',
            role: 'lookup',
            why: 'ok is false for 4·Di, who has no slip, so no line is made for Di.',
          },
          {
            match: 'result = append(result',
            note: 'add a report line',
            tone: 'green',
            role: 'push',
            why: 'The report ends as Al 90, Bo 80, Bo 80.',
          },
          {
            match: 'return result',
            note: 'Al 90, Bo 80, Bo 80',
            tone: 'green',
            role: 'result',
            why: "The same report as the main way, but its map never filed 2·Cy's slip.",
          },
        ],
        cost: {
          time: 'two walks over the list + one over the slips → O(s + g)',
          space: 'wanted set and gradeOf hold ≤ s cards → O(s)',
        },
      },
    },
  ],
};

export default spec;
