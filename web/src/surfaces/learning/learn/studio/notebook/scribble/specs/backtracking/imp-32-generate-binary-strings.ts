import type { GraphFrame, GraphScene, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: n = 3 → 000, 001, 010, 011, 100, 101, 110, 111 (8 strings).
 * Trace from the catalog solution (15 calls, 0 always tried before 1):
 *   "" → "0" → "00" → save 000, save 001
 *          → "01" → save 010, save 011
 *      → "1" → "10" → save 100, save 101
 *          → "11" → save 110, save 111
 */

const tree: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  directed: true,
  nodes: [
    { id: '""', x: 50, y: 0 },
    { id: '0', x: 27, y: 33 },
    { id: '1', x: 80, y: 33 },
    { id: '00', x: 12, y: 66 },
    { id: '01', x: 42, y: 66 },
    { id: '10', x: 68, y: 66 },
    { id: '11', x: 92, y: 66 },
    { id: '000', x: 4, y: 100 },
    { id: '001', x: 20, y: 100 },
    { id: '010', x: 36, y: 100 },
    { id: '011', x: 52, y: 100 },
  ],
  edges: [
    { from: '""', to: '0', weight: '+0' },
    { from: '""', to: '1', weight: '+1' },
    { from: '0', to: '00', weight: '+0' },
    { from: '0', to: '01', weight: '+1' },
    { from: '1', to: '10', weight: '+0' },
    { from: '1', to: '11', weight: '+1' },
    { from: '00', to: '000', weight: '+0' },
    { from: '00', to: '001', weight: '+1' },
    { from: '01', to: '010', weight: '+0' },
    { from: '01', to: '011', weight: '+1' },
  ],
};

const level1 = ['0', '1'];
const level2 = ['00', '01', '10', '11'];
const level3 = ['000', '001', '010', '011'];

type Board = NonNullable<GraphFrame['board']>;
const slots = (filled: number): Board => [{ label: 'slots filled', value: `${filled} of 3` }];

const empty8 = ['', '', '', '', '', '', '', ''];
const all8 = ['000', '001', '010', '011', '100', '101', '110', '111'];
const savedUpTo = (k: number) => all8.map((s, i) => (i < k ? s : ''));

const spec: ScribbleSpec = {
  itemId: 'imp-32-generate-binary-strings',
  title: 'How Binary Strings works',
  kicker: 'Three light switches, and every way to set them',
  steps: [
    {
      id: 'story',
      label: 'The switches',
      title: 'Every way to set three switches',
      tone: 'teal',
      body: [
        'A panel has **3** light switches in a row. Each one is [[blue|0]] (off) or [[orange|1]] (on).',
        'Write down **every** pattern the panel can show, like 010 or 111. No pattern twice, none missing.',
      ],
      note: 'The puzzle calls the number of switches n. Here n = 3.',
      scene: {
        kind: 'story',
        headline: 'List every on/off pattern',
        props: [
          {
            icon: 'bulb',
            label: 'Three switches',
            sub: 'each 0 or 1',
            tone: 'orange',
            badge: 'n=3',
          },
          { icon: 'scroll', label: 'Pattern list', sub: '000 … 111', tone: 'blue' },
        ],
        arrows: [{ from: 0, to: 1, label: 'write all', tone: 'faint', dashed: true }],
        footer: '0 = off, 1 = on. Order does not matter.',
      },
    },
    {
      id: 'growth',
      label: 'How many?',
      title: 'Every switch doubles the list',
      tone: 'pink',
      body: [
        'One switch: 0 or 1, two patterns. Add a switch and every old pattern splits in two: once with a 0, once with a 1.',
        'So n switches give **2 × 2 × … × 2 = 2ⁿ** patterns. For n = 3 that is **8**.',
      ],
      note: 'We must write every pattern, so the work grows just as fast. No trick avoids that.',
      scene: {
        kind: 'growth',
        headline: 'Two choices per switch',
        rows: [
          { left: '1 switch', right: '2 patterns' },
          { left: '2 switches', right: '4 patterns' },
          { left: '3 switches', right: '8 patterns' },
          { left: '10 switches', right: '1,024 patterns' },
          { left: '20 switches', right: '1,048,576 patterns' },
        ],
        mood: 'worried',
        footer: 'Our panel has 3 switches: 8 patterns.',
      },
    },
    {
      id: 'loops',
      label: 'Loops or forks?',
      title: 'Loops need to know n in advance',
      tone: 'red',
      body: [
        'For exactly 3 switches you could write 3 loops, one inside another. But n can be any number, and you can’t write “n loops” in code.',
        'Instead, write one small job: **fill the next slot**. It tries 0, then 1, and each time asks itself to fill the slot after.',
      ],
      note: 'A function that calls itself is called recursion.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to try every pattern',
        cards: [
          {
            title: 'Nested loops',
            lines: ['one loop per switch', '3 switches = 3 loops', 'any n? can’t write it'],
            value: 'stuck',
            tone: 'red',
            icon: 'chain',
          },
          {
            title: 'Fork and recurse',
            lines: ['one call per slot', 'try 0, then try 1', 'works for any n'],
            value: 'any n',
            tone: 'green',
            icon: 'tree',
            wins: true,
          },
        ],
        footer: 'Each call adds one digit and hands the rest on.',
      },
    },
    {
      id: 'tree',
      label: 'The fork tree',
      title: 'Every slot is a fork in the road',
      tone: 'orange',
      body: [
        'Start with an empty string, drawn **""**. At each slot the road forks: left adds a [[blue|0]], right adds a [[orange|1]].',
        'After 3 forks the string has 3 digits: that is a finished pattern. Every leaf at the bottom is one answer.',
      ],
      note: 'To keep the page tidy, only the 0 side’s leaves are drawn. The 1 side has 4 more.',
      scene: {
        ...tree,
        headline: 'Left adds 0, right adds 1',
        frames: [
          {
            hint: 'Start: an empty string, no slots filled yet.',
            nodes: { '""': 'current' },
            hide: [...level1, ...level2, ...level3],
            board: slots(0),
          },
          {
            hint: 'The first slot forks: the string becomes 0 or 1.',
            nodes: { '""': 'visited', '0': 'frontier', '1': 'frontier' },
            hide: [...level2, ...level3],
            board: slots(1),
          },
          {
            hint: 'The second slot: each of those forks again. 4 strings.',
            nodes: {
              '""': 'visited',
              '0': 'visited',
              '1': 'visited',
              '00': 'frontier',
              '01': 'frontier',
              '10': 'frontier',
              '11': 'frontier',
            },
            hide: level3,
            board: slots(2),
          },
          {
            hint: 'The third slot: 8 leaves. The 0 side’s 4 are drawn; 10 and 11 hide 2 each.',
            nodes: {
              '""': 'visited',
              '0': 'visited',
              '1': 'visited',
              '00': 'visited',
              '01': 'visited',
              '10': 'visited',
              '11': 'visited',
              '000': 'done',
              '001': 'done',
              '010': 'done',
              '011': 'done',
            },
            tags: { '10': '+2', '11': '+2' },
            board: [...slots(3), { label: 'leaves', value: '8', tone: 'green' }],
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Walk the forks',
      title: 'Go left first, then back up',
      tone: 'green',
      body: [
        'Walk the tree like a maze: always take the [[blue|0]] road first. When the string has 3 digits, **save** it and back up one fork.',
        'Backing up means a later slot gets rewritten: [[purple|circled]] slots were just rewritten, and the crossed-out digit is the choice we just finished.',
      ],
      note: 'No undo is needed: path+"0" builds a brand-new string, so the old one is still there to go back to.',
      scene: {
        kind: 'array',
        headline: 'The path and the saved list',
        rows: [
          { label: 'path', values: ['', '', ''], showIndex: true },
          { label: 'saved', values: empty8, showIndex: false },
        ],
        frames: [
          {
            hint: 'Start: the path is empty and nothing is saved.',
            board: [{ label: 'saved', value: '0 of 8' }],
          },
          {
            hint: 'Take 0, 0, 0. Three digits: save 000.',
            values: [['0', '0', '0'], savedUpTo(1)],
            marks: [
              { row: 0, from: 0, to: 2, tone: 'blue', style: 'fill' },
              { row: 1, from: 0, tone: 'green', style: 'ring' },
            ],
            board: [{ label: 'saved', value: '1 of 8' }],
          },
          {
            hint: 'Back up one fork. Slot 2 now tries 1: save 001.',
            values: [['0', '0', '1'], savedUpTo(2)],
            marks: [
              { row: 0, from: 2, tone: 'purple', style: 'ring' },
              { row: 1, from: 1, tone: 'green', style: 'ring' },
            ],
            board: [{ label: 'saved', value: '2 of 8' }],
          },
          {
            hint: 'Slot 2 tried both. Back up again: slot 1 becomes 1, slot 2 starts at 0 → 010.',
            values: [['0', '1', '0'], savedUpTo(3)],
            marks: [
              { row: 0, from: 1, to: 2, tone: 'purple', style: 'ring' },
              { row: 1, from: 2, tone: 'green', style: 'ring' },
            ],
            board: [{ label: 'saved', value: '3 of 8' }],
          },
          {
            hint: 'Back up one fork: 011. Saved.',
            values: [['0', '1', '1'], savedUpTo(4)],
            marks: [
              { row: 0, from: 2, tone: 'purple', style: 'ring' },
              { row: 1, from: 3, tone: 'green', style: 'ring' },
            ],
            board: [{ label: 'saved', value: '4 of 8' }],
            say: { text: 'every string that starts with 0 is done', tone: 'blue' },
          },
          {
            hint: 'Back up to the very first fork: slot 0 becomes 1, then 0, 0 → 100.',
            values: [['1', '0', '0'], savedUpTo(5)],
            marks: [
              { row: 0, from: 0, to: 2, tone: 'purple', style: 'ring' },
              { row: 1, from: 4, tone: 'green', style: 'ring' },
            ],
            board: [{ label: 'saved', value: '5 of 8' }],
          },
          {
            hint: 'Back up one fork: 101.',
            values: [['1', '0', '1'], savedUpTo(6)],
            marks: [
              { row: 0, from: 2, tone: 'purple', style: 'ring' },
              { row: 1, from: 5, tone: 'green', style: 'ring' },
            ],
            board: [{ label: 'saved', value: '6 of 8' }],
          },
          {
            hint: 'Back up two forks: slot 1 becomes 1, slot 2 starts at 0 → 110.',
            values: [['1', '1', '0'], savedUpTo(7)],
            marks: [
              { row: 0, from: 1, to: 2, tone: 'purple', style: 'ring' },
              { row: 1, from: 6, tone: 'green', style: 'ring' },
            ],
            board: [{ label: 'saved', value: '7 of 8' }],
          },
          {
            hint: 'Back up one fork: 111. That was the last road.',
            values: [['1', '1', '1'], all8],
            marks: [
              { row: 0, from: 2, tone: 'purple', style: 'ring' },
              { row: 1, from: 7, tone: 'green', style: 'ring' },
            ],
            board: [{ label: 'saved', value: '8 of 8', tone: 'green' }],
          },
          {
            hint: 'Every fork has tried both roads. 8 strings saved, 15 calls made.',
            marks: [{ row: 1, from: 0, to: 7, tone: 'green', style: 'done' }],
            board: [
              { label: 'saved', value: '8 of 8', tone: 'green' },
              { label: 'calls', value: '15' },
            ],
            say: { text: '2 × 2 × 2 = 8 patterns', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'All eight patterns',
      tone: 'pink',
      body: [
        'The list comes out in counting order: [[pink|000, 001, 010, 011, 100, 101, 110, 111]].',
        'The first half starts with 0 and the second half with 1: the two big branches of the tree.',
      ],
      note: 'Answer for n = 3: those 8 strings, in any order.',
      scene: {
        kind: 'array',
        headline: 'n = 3 gives 8 strings',
        rows: [{ label: 'answer', values: all8 }],
        frames: [
          {
            hint: 'Eight strings, each 3 digits long, none repeated.',
            marks: [{ row: 0, from: 0, to: 7, tone: 'green', style: 'done' }],
            board: [{ label: 'count', value: '8 = 2 × 2 × 2', tone: 'pink' }],
          },
          {
            hint: 'Left half: the 0 branch. Right half: the 1 branch.',
            marks: [
              { row: 0, from: 0, to: 3, tone: 'blue', style: 'bracket' },
              { row: 0, from: 4, to: 7, tone: 'orange', style: 'bracket' },
            ],
            board: [
              { label: 'start 0', value: '4', tone: 'blue' },
              { label: 'start 1', value: '4', tone: 'orange' },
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
        'btBin is one fork of the tree: if the path is full, save it; otherwise go left with a 0, then right with a 1.',
      ],
      note: 'The two calls in a row are the two roads at every fork.',
      scene: {
        kind: 'code',
        code: 'func genBinStrings(n int) []string {\n\tres := make([]string, 0)\n\tbtBin("", n, &res)\n\treturn res\n}\n\nfunc btBin(path string, n int, res *[]string) {\n\tif len(path) == n {\n\t\t*res = append(*res, path)\n\t\treturn\n\t}\n\tbtBin(path+"0", n, res)\n\tbtBin(path+"1", n, res)\n}\n',
        notes: [
          {
            match: 'res := make([]string, 0)',
            note: 'the saved list',
            tone: 'green',
            role: 'setup',
            why: 'Each finished pattern is added here, so the answer grows as the leaves of the tree are reached.',
          },
          {
            match: 'btBin("", n, &res)',
            note: 'start at the top: an empty path',
            tone: 'orange',
            role: 'recurse',
            why: 'The root of the tree is the empty string "". Every pattern grows from it one slot at a time.',
          },
          {
            match: 'return res',
            note: '000 … 111, all eight',
            tone: 'pink',
            role: 'result',
            why: 'Going left (0) before right (1) at every fork makes the patterns come out in counting order.',
          },
          {
            match: 'if len(path) == n {',
            note: 'all n slots filled?',
            tone: 'pink',
            role: 'guard',
            why: 'This one check replaces writing n nested loops: the job stops forking once the string is long enough.',
          },
          {
            match: '*res = append(*res, path)',
            note: 'save this pattern',
            tone: 'green',
            role: 'push',
            why: 'A full path is a leaf of the tree. Go strings never change, so saving it needs no copy.',
          },
          {
            match: 'return',
            note: 'back up one fork',
            tone: 'green',
            role: 'guard',
            why: 'A leaf has no roads below it, so control goes back to the fork above to try its other road.',
          },
          {
            match: 'btBin(path+"0", n, res)',
            note: 'left road: add a 0',
            tone: 'blue',
            role: 'recurse',
            why: 'path+"0" makes a new string, so the right road below still starts from the same path.',
          },
          {
            match: 'btBin(path+"1", n, res)',
            note: 'then the right road: add a 1',
            tone: 'orange',
            role: 'recurse',
            why: 'Runs only after the whole 0 branch is done, so the same slot now gets a 1 instead. Coming back and taking the other road is the backtrack.',
          },
        ],
        cost: {
          time: '2ⁿ strings, each n long → O(n · 2ⁿ)',
          space: 'O(n) call depth, plus the 2ⁿ saved strings',
        },
      },
    },
  ],
};

export default spec;
