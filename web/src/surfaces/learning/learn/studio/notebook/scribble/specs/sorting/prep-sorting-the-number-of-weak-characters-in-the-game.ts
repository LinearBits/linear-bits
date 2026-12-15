import type { ArrayFrame, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: heroes A–F = [[3,6],[5,4],[5,2],[2,3],[1,7],[4,1]] → 2 weak (D and F).
 * Trace from the catalog solution:
 *   sorted (attack down, ties defense up): C(5,2) B(5,4) F(4,1) A(3,6) D(2,3) E(1,7)
 *   C: 2 ≥ 0 → best 2;  B: 4 ≥ 2 → best 4;  F: 1 < 4 → weak (1);
 *   A: 6 ≥ 4 → best 6;  D: 3 < 6 → weak (2);  E: 7 ≥ 6 → best 7.  Answer 2.
 * Trap (ties defense down): B(5,4) C(5,2) … → C: 2 < 4 counted weak → 3 (wrong).
 * Brute force agrees: weak = D (beaten by A and B) and F (beaten by B and C).
 */

const names = ['A', 'B', 'C', 'D', 'E', 'F'];
const attack = [3, 5, 5, 2, 1, 4];
const defense = [6, 4, 2, 3, 7, 1];

/* Sorted by attack only, keeping B before C (the trap order). */
const trapOrder = [
  ['B', 'C', 'F', 'A', 'D', 'E'],
  [5, 5, 4, 3, 2, 1],
  [4, 2, 1, 6, 3, 7],
];
/* The catalog order: attack big to small, ties by defense small to big. */
const goodOrder = [
  ['C', 'B', 'F', 'A', 'D', 'E'],
  [5, 5, 4, 3, 2, 1],
  [2, 4, 1, 6, 3, 7],
];

type Marks = NonNullable<ArrayFrame['marks']>;

const rows = [
  { label: 'hero', values: names },
  { label: 'attack', values: attack },
  { label: 'defense', values: defense },
];

const now = (at: number): NonNullable<ArrayFrame['pointers']> => [
  { row: 2, at, label: 'now', tone: 'purple' },
];

/** Heroes already judged: green tick for safe, red cross for weak. */
const judged = (safe: number[], weak: number[]): Marks => [
  ...safe.map((from) => ({ row: 0, from, tone: 'green' as const, style: 'done' as const })),
  ...weak.map((from) => ({ row: 0, from, tone: 'red' as const, style: 'cross' as const })),
];

const best = (at: number): Marks => [{ row: 2, from: at, tone: 'green', style: 'ring' }];

const spec: ScribbleSpec = {
  itemId: 'prep-sorting-the-number-of-weak-characters-in-the-game',
  title: 'How Weak Characters works',
  kicker: 'Six game heroes, a sword number, a shield number, and one clever line-up',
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
          { icon: 'magnifier', label: 'Weak ones?', sub: 'count them', tone: 'pink' },
        ],
        arrows: [{ from: 0, to: 3, tone: 'faint', dashed: true }],
        footer: 'A (3, 6)  B (5, 4)  C (5, 2)  D (2, 3)  E (1, 7)  F (4, 1)',
      },
    },
    {
      id: 'weak',
      label: 'What weak means',
      title: 'Beaten on both, or safe?',
      tone: 'blue',
      body: [
        'Each column is one hero: name on top, [[orange|attack]] in the middle, [[blue|defense]] below.',
        'Look at four heroes. Two are beaten on both numbers. Two are safe, for two different reasons.',
      ],
      note: 'A tie on attack protects you, even if the other hero has a bigger shield.',
      scene: {
        kind: 'array',
        headline: 'Heroes A to F',
        showIndex: false,
        rows,
        frames: [
          {
            hint: 'F (4, 1) against B (5, 4): B hits harder and blocks better. F is weak.',
            marks: [
              { row: 1, from: 1, tone: 'orange', style: 'ring' },
              { row: 2, from: 1, tone: 'blue', style: 'ring' },
              { row: 0, from: 5, tone: 'red', style: 'cross' },
            ],
            hops: [{ from: 1, to: 5, tone: 'red', label: 'beats' }],
            board: [{ label: 'weak', value: 'F' }],
          },
          {
            hint: 'D (2, 3) against A (3, 6): A wins on both numbers. D is weak too.',
            marks: [
              { row: 1, from: 0, tone: 'orange', style: 'ring' },
              { row: 2, from: 0, tone: 'blue', style: 'ring' },
              { row: 0, from: 3, tone: 'red', style: 'cross' },
              { row: 0, from: 5, tone: 'red', style: 'cross' },
            ],
            hops: [{ from: 0, to: 3, tone: 'red', label: 'beats' }],
            board: [{ label: 'weak', value: 'F, D' }],
          },
          {
            hint: 'C (5, 2) against B (5, 4): same attack. A tie is not a win, so C is safe.',
            marks: [
              { row: 1, from: 1, to: 2, tone: 'orange', style: 'bracket' },
              { row: 0, from: 2, tone: 'green', style: 'done' },
            ],
            board: [{ label: 'weak', value: 'F, D' }],
            say: { text: 'nobody has more than 5 attack', tone: 'green' },
          },
          {
            hint: 'E (1, 7) has the best shield of all. Nobody beats a 7, so E is safe.',
            marks: [
              { row: 2, from: 4, tone: 'blue', style: 'ring' },
              { row: 0, from: 4, tone: 'green', style: 'done' },
            ],
            board: [{ label: 'weak', value: 'F, D' }],
          },
        ],
      },
    },
    {
      id: 'every-pair',
      label: 'Check every pair?',
      title: 'Checking everyone is slow',
      tone: 'pink',
      body: [
        'The first idea: every hero checks every other hero. Six heroes means 6 × 5 = 30 checks.',
        'A big game can have 100,000 heroes. That is about **10 billion** checks.',
      ],
      note: 'Double the heroes and the checks go up about four times.',
      scene: {
        kind: 'growth',
        headline: 'Every hero against every other',
        rows: [
          { left: '6 heroes', right: '30 checks' },
          { left: '1,000 heroes', right: '999,000 checks' },
          { left: '100,000 heroes', right: '10 billion' },
        ],
        mood: 'worried',
        footer: 'Lining the heroes up first saves almost all of that.',
      },
    },
    {
      id: 'line-up',
      label: 'Line them up',
      title: 'Strongest swords at the front',
      tone: 'orange',
      body: [
        'Line the heroes up by [[orange|attack]], biggest first. Now everyone ahead of you hits at least as hard as you.',
        'Walk down the line, remembering the [[green|best shield]] seen so far. If your shield is smaller, someone ahead beats your shield. Their sword is at least as big…',
      ],
      note: '“At least as big” is not “bigger”. That gap is a trap. Look next.',
      scene: {
        kind: 'array',
        headline: 'Sort by attack, biggest first',
        showIndex: false,
        rows,
        frames: [
          {
            hint: 'The heroes as they came: A, B, C, D, E, F.',
          },
          {
            hint: 'Lined up by attack: B and C (5), F (4), A (3), D (2), E (1).',
            values: trapOrder,
            fresh: true,
            marks: [{ row: 1, from: 0, to: 5, tone: 'orange', style: 'fill' }],
            say: { text: 'B and C tie on 5. Who goes first?', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'trap',
      label: 'The tie trap',
      title: 'A tie makes a fake weak hero',
      tone: 'red',
      body: [
        'Say B stands before C. B’s shield is 4, so the best shield becomes 4.',
        'Then C arrives with shield 2. 2 is smaller than 4, so C gets counted as weak. But B does **not** hit harder than C! Both have attack 5.',
      ],
      note: 'This line-up would count 3 weak heroes. The true answer is 2.',
      scene: {
        kind: 'array',
        headline: 'Ties with the bigger shield first',
        showIndex: false,
        rows: [
          { label: 'hero', values: trapOrder[0]! },
          { label: 'attack', values: trapOrder[1]! },
          { label: 'defense', values: trapOrder[2]! },
        ],
        frames: [
          {
            hint: 'B: shield 4 is not smaller than 0. B is safe. Best shield is now 4.',
            pointers: now(0),
            marks: [...best(0), ...judged([0], [])],
            board: [
              { label: 'best shield', value: '4', tone: 'green' },
              { label: 'weak', value: '0' },
            ],
          },
          {
            hint: 'C: shield 2 is smaller than 4, so C is counted weak. Wrong: B ties C on attack!',
            pointers: now(1),
            marks: [
              ...best(0),
              ...judged([0], [1]),
              { row: 1, from: 0, to: 1, tone: 'red', style: 'bracket' },
            ],
            board: [
              { label: 'best shield', value: '4', tone: 'green' },
              { label: 'weak', value: '1 (fake!)', tone: 'red' },
            ],
            say: { text: '5 is not more than 5: C is really safe', tone: 'red' },
          },
        ],
      },
    },
    {
      id: 'fix',
      label: 'The fix',
      title: 'In a tie, the smaller shield goes first',
      tone: 'purple',
      body: [
        'Here is the clever bit. When two heroes tie on attack, put the one with the [[blue|smaller shield]] first.',
        'Now a teammate with the same attack is never ahead of you with a bigger shield. So a bigger best shield must belong to someone who hits **harder**.',
      ],
      note: 'The sort does both jobs: attack big to small, and in a tie, defense small to big.',
      scene: {
        kind: 'cards',
        headline: 'B and C tie on attack 5: whose shield first?',
        cards: [
          {
            title: 'Bigger first',
            lines: ['B (5, 4), then C (5, 2)', 'C: 2 < 4, counted weak', 'but B only ties C'],
            value: '3 ✗',
            tone: 'red',
          },
          {
            title: 'Smaller first',
            lines: ['C (5, 2), then B (5, 4)', 'B: 4 ≥ 2, safe', 'C was first: safe'],
            value: '2 ✓',
            tone: 'green',
            wins: true,
          },
        ],
        footer: 'Same heroes, same walk. Only the tie order changed.',
      },
    },
    {
      id: 'walk',
      label: 'Walk the line',
      title: 'Count the weak heroes',
      tone: 'green',
      body: [
        'Press play. The [[purple|now]] arrow walks down the line. The [[green|green ring]] marks the best shield so far.',
        'Shield smaller than the best? That hero is weak. Otherwise the hero is safe and may become the new best shield.',
      ],
      note: 'The best shield starts at 0, smaller than any real shield.',
      scene: {
        kind: 'array',
        headline: 'Attack big to small, ties shield small first',
        showIndex: false,
        rows: [
          { label: 'hero', values: goodOrder[0]! },
          { label: 'attack', values: goodOrder[1]! },
          { label: 'defense', values: goodOrder[2]! },
        ],
        frames: [
          {
            hint: 'C: shield 2 is not smaller than 0. Safe. Best shield is now 2.',
            pointers: now(0),
            marks: [...best(0), ...judged([0], [])],
            board: [
              { label: 'best shield', value: '2', tone: 'green' },
              { label: 'weak', value: '0' },
            ],
          },
          {
            hint: 'B: shield 4 is not smaller than 2. Safe. Best shield is now 4.',
            pointers: now(1),
            marks: [...best(1), ...judged([0, 1], [])],
            board: [
              { label: 'best shield', value: '4', tone: 'green' },
              { label: 'weak', value: '0' },
            ],
          },
          {
            hint: 'F: shield 1 is smaller than 4. B is ahead with more attack too. F is weak!',
            pointers: now(2),
            marks: [...best(1), ...judged([0, 1], [2])],
            board: [
              { label: 'best shield', value: '4', tone: 'green' },
              { label: 'weak', value: '1', tone: 'red' },
            ],
          },
          {
            hint: 'A: shield 6 is not smaller than 4. Safe. Best shield is now 6.',
            pointers: now(3),
            marks: [...best(3), ...judged([0, 1, 3], [2])],
            board: [
              { label: 'best shield', value: '6', tone: 'green' },
              { label: 'weak', value: '1', tone: 'red' },
            ],
          },
          {
            hint: 'D: shield 3 is smaller than 6. A is ahead with more attack too. D is weak!',
            pointers: now(4),
            marks: [...best(3), ...judged([0, 1, 3], [2, 4])],
            board: [
              { label: 'best shield', value: '6', tone: 'green' },
              { label: 'weak', value: '2', tone: 'red' },
            ],
          },
          {
            hint: 'E: shield 7 is not smaller than 6. Safe. The line is done: 2 weak heroes.',
            pointers: now(5),
            marks: [...best(5), ...judged([0, 1, 3, 5], [2, 4])],
            board: [
              { label: 'best shield', value: '7', tone: 'green' },
              { label: 'weak', value: '2', tone: 'red' },
            ],
            say: { text: 'F and D are weak; C, B, A, E are safe', tone: 'green' },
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
        'Of the six heroes, **D** and **F** are weak. B beats F, and A beats D, on both sword and shield.',
        'The answer is **2**. And it took one sort and one walk, not 30 checks.',
      ],
      note: 'Answer: 2.',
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
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'sort.Slice lines the heroes up: attack big to small, and in a tie, shield small to big. Then one loop walks the line with maxDef, the best shield so far.',
      ],
      note: 'Each p is one hero: p[0] is attack, p[1] is defense.',
      scene: {
        kind: 'code',
        code: 'import "sort"\n\nfunc numberOfWeakCharacters(properties [][]int) int {\n\tsort.Slice(properties, func(i, j int) bool {\n\t\tif properties[i][0] == properties[j][0] {\n\t\t\treturn properties[i][1] < properties[j][1]\n\t\t}\n\t\treturn properties[i][0] > properties[j][0]\n\t})\n\tmaxDef, cnt := 0, 0\n\tfor _, p := range properties {\n\t\tif p[1] < maxDef {\n\t\t\tcnt++\n\t\t} else {\n\t\t\tmaxDef = p[1]\n\t\t}\n\t}\n\treturn cnt\n}\n',
        notes: [
          {
            match: 'sort.Slice(properties',
            note: 'line the heroes up',
            tone: 'purple',
            role: 'sort',
            why: 'With strongest swords first, everyone ahead of you hits at least as hard.',
          },
          {
            match: 'properties[i][0] == properties[j][0]',
            note: 'same attack? the tie rule…',
            tone: 'blue',
            role: 'compare',
            why: 'Without a tie rule, B (5,4) ahead of C (5,2) would make C a fake weak hero.',
          },
          {
            match: 'return properties[i][1] < properties[j][1]',
            note: '…smaller shield goes first',
            tone: 'blue',
            role: 'result',
            why: 'A same-attack teammate is never ahead of you with a bigger shield.',
          },
          {
            match: 'return properties[i][0] > properties[j][0]',
            note: 'otherwise bigger attack goes first',
            tone: 'orange',
            role: 'result',
            why: 'Order: C, B, F, A, D, E.',
          },
          {
            match: 'maxDef, cnt := 0, 0',
            note: 'best shield so far, weak count',
            tone: 'green',
            role: 'setup',
            why: 'One number remembers the best shield of everyone ahead.',
          },
          {
            match: 'for _, p := range properties',
            note: 'walk down the line',
            tone: 'purple',
            role: 'loop',
            why: 'One walk after the sort replaces 30 hero-vs-hero checks.',
          },
          {
            match: 'if p[1] < maxDef',
            note: 'shield below the best? weak',
            tone: 'red',
            role: 'compare',
            why: 'That best shield belongs to someone who hits harder, so this hero is beaten on both.',
          },
          {
            match: 'cnt++',
            note: 'one more weak hero',
            tone: 'red',
            role: 'update',
            why: 'F and then D get counted.',
          },
          {
            match: 'maxDef = p[1]',
            note: 'safe: maybe a new best shield',
            tone: 'green',
            role: 'update',
            why: 'Best shield goes 2, 4, 6, 7.',
          },
          {
            match: 'return cnt',
            note: 'the weak heroes',
            tone: 'pink',
            role: 'result',
            why: 'Two: D and F.',
          },
        ],
        cost: {
          time: 'one sort, then one walk → O(n log n)',
          space: 'sort in place + two counters → O(log n) extra',
        },
      },
    },
  ],
};

export default spec;
