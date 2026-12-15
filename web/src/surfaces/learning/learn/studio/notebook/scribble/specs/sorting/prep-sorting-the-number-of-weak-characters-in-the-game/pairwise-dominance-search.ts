import type { ArrayFrame, GridFrame, ScribbleSpec, SpecCell } from '../../../spec/scribbleSpec';

/*
 * Example: heroes A–F = [ [3,6], [5,4], [5,2], [2,3], [1,7], [4,1] ] → 2 weak (D, F),
 * the reference's. Trace from the Go variant (each hero asks the others in order A–F,
 * skipping itself, and stops at the first one with more attack AND more defense):
 *   A: B C D E F all no (5 checks)   B: A C D E F all no (5)   C: A B D E F all no (5)
 *   D: A yes → weak, stop (1)        E: A B C D F all no (5)
 *   F: A no, B yes → weak, stop (2)  → weak = 2 after 23 checks (of 30 pairs).
 */

const names = ['A', 'B', 'C', 'D', 'E', 'F'];
const attack = [3, 5, 5, 2, 1, 4];
const defense = [6, 4, 2, 3, 7, 1];

const rows = [
  { label: 'hero', values: names },
  { label: 'attack', values: attack },
  { label: 'defense', values: defense },
];

/* Each asker's answers, column by column (A–F); '—' is the hero itself. */
const answers: SpecCell[][] = [
  ['—', 'no', 'no', 'no', 'no', 'no'],
  ['no', '—', 'no', 'no', 'no', 'no'],
  ['no', 'no', '—', 'no', 'no', 'no'],
  ['yes', '', '', '—', '', ''],
  ['no', 'no', 'no', 'no', '—', 'no'],
  ['no', 'yes', '', '', '', '—'],
];

const blankRow = (r: number): SpecCell[] => names.map((_, c) => (c === r ? '—' : ''));

/** The grid after the first `asked` heroes have finished asking. */
const after = (asked: number): SpecCell[][] =>
  answers.map((row, r) => (r < asked ? row : blankRow(r)));

type Marks = NonNullable<GridFrame['marks']>;

const safeRow = (r: number): Marks => [{ r, c: 0, c2: 5, tone: 'green', style: 'done' }];
const witness = (r: number, c: number): Marks => [
  { r, c, tone: 'red', style: 'fill' },
  { r, c, tone: 'red', style: 'ring' },
];

const chips = (weak: number, checks: number): NonNullable<GridFrame['board']> => [
  { label: 'weak', value: String(weak), tone: weak > 0 ? 'red' : 'purple' },
  { label: 'checks', value: String(checks), tone: 'blue' },
];

type ArrayMarks = NonNullable<ArrayFrame['marks']>;

const judged = (safe: number[], weak: number[]): ArrayMarks => [
  ...safe.map((from) => ({ row: 0, from, tone: 'green' as const, style: 'done' as const })),
  ...weak.map((from) => ({ row: 0, from, tone: 'red' as const, style: 'cross' as const })),
];

const spec: ScribbleSpec = {
  itemId: 'prep-sorting-the-number-of-weak-characters-in-the-game',
  solution: {
    approachId: 'pairwise-dominance-search',
    label: 'Pairwise dominance search',
    file: 'variants/pairwise-dominance-search.go',
  },
  title: 'Weak Characters by checking every pair',
  kicker: 'Six game heroes, and each one asks everyone else: do you beat me at both?',
  steps: [
    {
      id: 'story',
      label: 'Six heroes',
      title: 'Who gets beaten at everything?',
      tone: 'teal',
      body: [
        'A game has six heroes, A to F. Each has an [[orange|attack]] number (how hard their sword hits) and a [[blue|defense]] number (how strong their shield is).',
        'A hero is **weak** if some other hero beats them at **both**: more attack *and* more defense. How many heroes are weak?',
      ],
      note: '“More” means strictly more. Having the same attack is not beating you.',
      scene: {
        kind: 'story',
        headline: 'Weak = beaten on sword AND shield',
        props: [
          {
            icon: 'person',
            label: 'Six heroes',
            sub: 'A, B, C, D, E, F',
            tone: 'purple',
            badge: '6',
          },
          { icon: 'bomb', label: 'Attack', sub: 'sword power', tone: 'orange' },
          { icon: 'lock', label: 'Defense', sub: 'shield power', tone: 'blue' },
          { icon: 'magnifier', label: 'Weak ones?', sub: 'ask everyone', tone: 'pink' },
        ],
        arrows: [{ from: 0, to: 3, tone: 'faint', dashed: true }],
        footer: 'A (3, 6)  B (5, 4)  C (5, 2)  D (2, 3)  E (1, 7)  F (4, 1)',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Line them up, or ask everyone?',
      tone: 'pink',
      body: [
        'The main way sorts the heroes (attack big to small, and on a tie, shield small first), then walks the line once, remembering the best shield so far.',
        'This way skips the clever sort. Each hero simply asks [[purple|every other hero]]: do you beat me on **both** numbers? The first yes makes the hero weak, and the asking stops.',
      ],
      note: 'Simple and hard to get wrong, but slow: up to n × (n − 1) checks, O(n²) time. It needs no extra memory: O(1) space.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to find the weak heroes',
        cards: [
          {
            title: 'Line-up',
            lines: [
              'sort by attack, ties shield',
              'walk with the best shield',
              'one sort, one walk',
            ],
            value: 'O(n log n)',
            tone: 'blue',
            icon: 'person',
          },
          {
            title: 'Ask everyone',
            lines: [
              'each hero asks each other',
              'more attack AND defense?',
              'stop at the first yes',
            ],
            value: 'O(n²)',
            tone: 'green',
            icon: 'magnifier',
            wins: true,
          },
        ],
        footer: 'Here we follow ask-everyone.',
      },
    },
    {
      id: 'beats',
      label: 'One question',
      title: 'Do you beat me on both?',
      tone: 'blue',
      body: [
        'Each column is one hero: name on top, [[orange|attack]] in the middle, [[blue|defense]] below.',
        'Hero X asks hero Y: is your attack **bigger** than mine, and your defense **bigger** too? Both must be a strict yes. One yes on both is enough: X is weak, and X asks nobody else.',
      ],
      note: 'Same is not bigger. A tie on attack is a no, whatever the shields say.',
      scene: {
        kind: 'array',
        headline: 'Heroes A to F',
        showIndex: false,
        rows,
        frames: [
          {
            hint: 'D (2, 3) asks A (3, 6): attack 3 > 2 yes, defense 6 > 3 yes. D is weak. Stop asking.',
            marks: [
              { row: 1, from: 0, tone: 'orange', style: 'ring' },
              { row: 2, from: 0, tone: 'blue', style: 'ring' },
              { row: 0, from: 3, tone: 'red', style: 'cross' },
            ],
            hops: [{ from: 0, to: 3, tone: 'red', label: 'beats' }],
          },
          {
            hint: 'A (3, 6) asks B (5, 4): attack 5 > 3 yes, but defense 4 is not bigger than 6. No.',
            marks: [
              { row: 1, from: 1, tone: 'orange', style: 'ring' },
              { row: 2, from: 1, tone: 'red', style: 'cross' },
            ],
            say: { text: 'one yes is not enough: it must be both', tone: 'orange' },
          },
          {
            hint: 'C (5, 2) asks B (5, 4): attack 5 is not bigger than 5. No, even with the bigger shield.',
            marks: [
              { row: 1, from: 1, to: 2, tone: 'orange', style: 'bracket' },
              { row: 2, from: 1, tone: 'blue', style: 'ring' },
            ],
            say: { text: 'a tie is not a win', tone: 'red' },
          },
        ],
      },
    },
    {
      id: 'ask',
      label: 'Everyone asks',
      title: 'Each hero asks the others in turn',
      tone: 'green',
      body: [
        'Each **row** is one hero asking, each **column** the hero being asked, in order A to F. [[red|yes]] means “I beat you on both”. The dash is the hero meeting itself: skipped.',
        'An empty box was never asked: the first yes ends that hero’s row.',
      ],
      note: 'A (3, 6) B (5, 4) C (5, 2) D (2, 3) E (1, 7) F (4, 1). Rows ask, columns answer.',
      scene: {
        kind: 'grid',
        headline: 'Row asks column: do you beat me?',
        rowLabels: names,
        colLabels: names,
        cells: after(0),
        frames: [
          {
            hint: 'Nobody has asked yet. The dashes are each hero meeting itself.',
            board: chips(0, 0),
          },
          {
            hint: 'A (3, 6): B, C, F hit harder but block worse; E blocks better but hits softer. Safe.',
            values: after(1),
            marks: safeRow(0),
            board: chips(0, 5),
          },
          {
            hint: 'B (5, 4): C ties it on attack, and nobody hits harder than 5. Safe.',
            values: after(2),
            marks: [...safeRow(0), ...safeRow(1)],
            board: chips(0, 10),
          },
          {
            hint: 'C (5, 2): four heroes have bigger shields, but none hits harder than 5. Safe.',
            values: after(3),
            marks: [...safeRow(0), ...safeRow(1), ...safeRow(2)],
            board: chips(0, 15),
          },
          {
            hint: 'D (2, 3) asks A (3, 6) first: yes on both! D is weak. B, C, E, F are never asked.',
            values: after(4),
            marks: [...safeRow(0), ...safeRow(1), ...safeRow(2), ...witness(3, 0)],
            board: chips(1, 16),
          },
          {
            hint: 'E (1, 7): everyone hits harder, but nobody’s shield beats 7. Safe.',
            values: after(5),
            marks: [...safeRow(0), ...safeRow(1), ...safeRow(2), ...witness(3, 0), ...safeRow(4)],
            board: chips(1, 21),
          },
          {
            hint: 'F (4, 1) asks A: less attack, no. Then B (5, 4): yes on both! F is weak.',
            values: after(6),
            marks: [
              ...safeRow(0),
              ...safeRow(1),
              ...safeRow(2),
              ...witness(3, 0),
              ...safeRow(4),
              ...witness(5, 1),
            ],
            board: chips(2, 23),
          },
          {
            hint: 'Done: rows D and F found a yes. 23 checks, not 30: those two rows stopped early.',
            marks: [
              ...safeRow(0),
              ...safeRow(1),
              ...safeRow(2),
              ...witness(3, 0),
              ...safeRow(4),
              ...witness(5, 1),
            ],
            board: chips(2, 23),
            say: { text: 'weak heroes: D and F', tone: 'red' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Two weak heroes',
      tone: 'pink',
      body: [
        'Of the six heroes, **D** and **F** are weak. A beats D, and B beats F, on both sword and shield.',
        'The answer is **2**. It took 23 checks out of the 30 possible pairs.',
      ],
      note: 'Answer: 2. (C also beats F, but F stopped asking at B.)',
      scene: {
        kind: 'array',
        headline: 'Heroes A to F',
        showIndex: false,
        rows,
        frames: [
          {
            hint: 'D (2, 3) and F (4, 1) are weak. The other four are safe.',
            marks: judged([0, 1, 2, 4], [3, 5]),
            board: [{ label: 'weak heroes', value: '2', tone: 'green' }],
            say: { text: 'answer: 2 ✓', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'cost',
      label: 'How many checks',
      title: 'Everyone asking everyone adds up',
      tone: 'purple',
      body: [
        'A safe hero always asks all n − 1 others. If nobody is weak, that is n × (n − 1) checks. Double the heroes and the checks go up about **four** times.',
        'Early stops only help the weak heroes. The safe ones ask everyone.',
      ],
      note: 'Fine for a handful of heroes. For 100,000 of them, the line-up’s one sort and one walk wins by far.',
      scene: {
        kind: 'growth',
        headline: 'Checks when nobody stops early',
        rows: [
          { left: '6 heroes', right: '30 checks' },
          { left: '1,000 heroes', right: '999,000 checks' },
          { left: '100,000 heroes', right: '10 billion' },
        ],
        mood: 'worried',
        footer: 'The line-up needs about n log n steps instead.',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'The outer loop is the hero asking (a row of the grid); the inner loop is the hero being asked (a column). property[0] is attack and property[1] is defense.',
      ],
      note: 'break leaves only the inner loop: the next hero starts asking from A again.',
      scene: {
        kind: 'code',
        code: 'func numberOfWeakCharacters(properties [][]int) int {\n\tweak := 0\n\tfor candidate, property := range properties {\n\t\tfor opponent, other := range properties {\n\t\t\tif candidate == opponent {\n\t\t\t\tcontinue\n\t\t\t}\n\t\t\tif property[0] < other[0] && property[1] < other[1] {\n\t\t\t\tweak++\n\t\t\t\tbreak\n\t\t\t}\n\t\t}\n\t}\n\treturn weak\n}\n',
        notes: [
          {
            match: 'weak := 0',
            note: 'weak heroes found so far',
            tone: 'red',
            role: 'setup',
            why: 'Each hero adds at most one to the count, the moment someone beats them.',
          },
          {
            match: 'for candidate, property := range properties',
            note: 'each hero takes a turn asking: a row',
            tone: 'purple',
            role: 'loop',
            why: 'No clever sort: every hero simply gets a turn to check whether anyone beats them.',
          },
          {
            match: 'for opponent, other := range properties',
            note: 'ask every hero, A to F: a column',
            tone: 'blue',
            role: 'loop',
            why: 'A safe hero must ask all n − 1 others, which is why this way costs about n × n checks.',
          },
          {
            match: 'if candidate == opponent',
            note: 'meeting yourself: skip (the dash)',
            tone: 'teal',
            role: 'guard',
            why: 'A hero can never beat themselves, so that box is skipped.',
          },
          {
            match: 'continue',
            note: 'on to the next hero',
            tone: 'teal',
            role: 'guard',
            why: 'Skipping keeps the strict test below from comparing a hero with itself.',
          },
          {
            match: 'if property[0] < other[0] && property[1] < other[1]',
            note: 'more attack AND more defense?',
            tone: 'orange',
            role: 'compare',
            why: 'Both must be strictly bigger — a tie on attack or defense does not count, so no tie-break sort is needed.',
          },
          {
            match: 'weak++',
            note: 'a yes: this hero is weak',
            tone: 'red',
            role: 'update',
            why: 'A beats D on both, so D is counted here; later B beats F.',
          },
          {
            match: 'break',
            note: 'stop asking: one yes is enough',
            tone: 'green',
            role: 'guard',
            why: 'One yes already proves the hero weak; D stops after 1 check, saving the rest of its row.',
          },
          {
            match: 'return weak',
            note: 'how many heroes found a yes',
            tone: 'pink',
            role: 'result',
            why: 'D and F were beaten, so the answer is 2 — after 23 of the 30 possible checks.',
          },
        ],
        cost: {
          time: 'every hero may ask every other → O(n²)',
          space: 'two loop counters and a tally → O(1)',
        },
      },
    },
  ],
};

export default spec;
