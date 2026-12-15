import type { GraphFrame, GraphScene, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: p1 (1,0), p2 (2,3), p3 (3,1), p4 (0,2) — a tilted square → true.
 * Trace from the catalog solution (squared distances):
 *   d1 p1-p2 = 1+9 = 10, d2 p1-p3 = 4+1 = 5, d3 p1-p4 = 1+4 = 5
 *   side = min = 5, diag = max = 10 (side ≠ 0, go on)
 *   d4 p2-p3 = 1+4 = 5, d5 p2-p4 = 4+1 = 5, d6 p3-p4 = 9+1 = 10
 *   pairs [10, 5, 5, 5, 5, 10] → counts {10: 2, 5: 4} → 4 sides, 2 diagonals → true
 * Trap: rhombus p1 (0,0), p2 (2,1), p3 (3,3), p4 (1,2):
 *   d1..d3 = 5, 18, 5 → side 5, diag 18; pairs [5, 18, 5, 5, 2, 5]
 *   counts {5: 4, 18: 1, 2: 1} → counts[diag] = 1 ≠ 2 → false
 * Graph positions: x = 15 + 23·X, y = 85 − 25·Y.
 */

const tilted: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  nodes: [
    { id: 'p1', x: 38, y: 85 },
    { id: 'p2', x: 61, y: 10 },
    { id: 'p3', x: 84, y: 60 },
    { id: 'p4', x: 15, y: 35 },
  ],
  edges: [
    { from: 'p1', to: 'p2', hidden: true },
    { from: 'p1', to: 'p3', hidden: true },
    { from: 'p1', to: 'p4', hidden: true },
    { from: 'p2', to: 'p3', hidden: true },
    { from: 'p2', to: 'p4', hidden: true },
    { from: 'p3', to: 'p4', hidden: true },
  ],
};

/** Only p1's three strings: the other three are measured in the next step. */
const fromP1: Omit<GraphScene, 'frames' | 'headline'> = {
  ...tilted,
  edges: tilted.edges.filter((edge) => edge.from === 'p1'),
};

const coords = { p1: '(1,0)', p2: '(2,3)', p3: '(3,1)', p4: '(0,2)' };

const rhombus: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  nodes: [
    { id: 'p1', x: 15, y: 85 },
    { id: 'p2', x: 61, y: 60 },
    { id: 'p3', x: 84, y: 10 },
    { id: 'p4', x: 38, y: 35 },
  ],
  edges: [
    { from: 'p1', to: 'p2' },
    { from: 'p1', to: 'p3' },
    { from: 'p1', to: 'p4' },
    { from: 'p2', to: 'p3' },
    { from: 'p2', to: 'p4' },
    { from: 'p3', to: 'p4' },
  ],
};

type Edge = NonNullable<GraphFrame['edges']>[number];
const side = (from: string, to: string): Edge => ({ from, to, tone: 'blue', style: 'bold' });
const diag = (from: string, to: string): Edge => ({ from, to, tone: 'orange', style: 'bold' });
const now = (from: string, to: string): Edge => ({ from, to, tone: 'pink', style: 'bold' });

const allSix: Edge[] = [
  diag('p1', 'p2'),
  side('p1', 'p3'),
  side('p1', 'p4'),
  side('p2', 'p3'),
  side('p2', 'p4'),
  diag('p3', 'p4'),
];

const spec: ScribbleSpec = {
  itemId: 'prep-intervals-is-square',
  title: 'How Is Square works',
  kicker: 'Four pins on a map, six strings between them, and a tally',
  steps: [
    {
      id: 'story',
      label: 'Four pins',
      title: 'Do four pins make a square?',
      tone: 'teal',
      body: [
        'A treasure map has four pins at (1, 0), (2, 3), (3, 1) and (0, 2). The pins come in a jumbled order.',
        'Are they the four corners of a **perfect square**? The square is allowed to be tilted, like a floor tile turned onto its corner.',
      ],
      note: 'All four pins sit on whole-number grid points. A "square" of size 0 (pins on top of each other) does not count.',
      scene: {
        kind: 'story',
        headline: 'Square or not?',
        props: [
          { icon: 'map', label: 'Four pins', sub: 'any order', tone: 'orange', badge: '4' },
          { icon: 'chain', label: 'Strings', sub: 'pin to pin', tone: 'blue' },
          { icon: 'magnifier', label: 'Square?', sub: 'true or false', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'measure', tone: 'faint', dashed: true },
          { from: 1, to: 2, label: 'compare', tone: 'faint', dashed: true },
        ],
        footer: 'Pins: (1,0) (2,3) (3,1) (0,2)',
      },
    },
    {
      id: 'ideas',
      label: 'Obvious ideas',
      title: 'Equal sides are not enough',
      tone: 'pink',
      body: [
        'Idea one: check the four sides are equal. But a squashed **diamond** (a rhombus) has four equal sides too.',
        'Idea two: measure the corner angles. That needs a known order of corners and messy decimals. Instead, measure **every pair** of pins: all six strings.',
      ],
      note: 'A square has 4 equal sides AND 2 equal diagonals, and a diagonal is longer than a side.',
      scene: {
        kind: 'cards',
        headline: 'Three ways to test the pins',
        cards: [
          {
            title: 'Equal sides',
            lines: ['4 sides the same?', 'a diamond passes', 'too'],
            value: 'wrong',
            tone: 'red',
            icon: 'gem',
          },
          {
            title: 'Angles',
            lines: ['4 right angles?', 'which pin next?', 'decimals'],
            value: 'messy',
            tone: 'orange',
            icon: 'magnifier',
          },
          {
            title: 'All 6 pairs',
            lines: ['measure all pairs', '4 short + 2 long', 'equal in groups'],
            value: '6 checks',
            tone: 'green',
            icon: 'chain',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'squared',
      label: 'Squared lengths',
      title: 'Measure without square roots',
      tone: 'orange',
      body: [
        'A string from p1 (1, 0) to p3 (3, 1) goes 2 across and 1 up. Its length squared is 2 × 2 + 1 × 1 = [[pink|5]].',
        'We never take the square root: two strings are equal exactly when their squared lengths are equal, and whole numbers stay whole.',
      ],
      note: 'In a square, the 4 sides all have one squared length and the 2 diagonals share a bigger one.',
      scene: {
        ...tilted,
        headline: 'dx² + dy² for one string',
        frames: [
          {
            hint: 'p1 (1, 0) to p3 (3, 1): dx = −2, dy = −1. Squared: 4 + 1 = 5.',
            tags: coords,
            nodes: { p1: 'current', p3: 'current' },
            edges: [now('p1', 'p3')],
            board: [
              { label: 'dx', value: '1 − 3 = −2', tone: 'teal' },
              { label: 'dy', value: '0 − 1 = −1', tone: 'teal' },
              { label: 'p1-p3', value: '4 + 1 = 5', tone: 'pink' },
            ],
          },
          {
            hint: 'In a real square: 4 blue sides, all the same, and 2 longer orange diagonals.',
            tags: coords,
            edges: allSix,
            board: [
              { label: 'sides', value: '4 equal', tone: 'blue' },
              { label: 'diagonals', value: '2 equal, longer', tone: 'orange' },
            ],
          },
        ],
      },
    },
    {
      id: 'from-p1',
      label: 'Strings from p1',
      title: 'p1 touches two sides and a diagonal',
      tone: 'blue',
      body: [
        'Whatever order the pins come in, the corner p1 is joined to its two neighbours by **sides** and to the far corner by a **diagonal**.',
        'So from p1’s three strings, the [[blue|shortest]] must be the side and the [[orange|longest]] must be the diagonal, if this is a square at all.',
      ],
      note: 'If the shortest were 0, two pins would sit on the same spot: answer false straight away.',
      scene: {
        ...fromP1,
        headline: 'd1, d2, d3 all start at p1',
        frames: [
          {
            hint: 'Start: four pins, no strings measured yet.',
            tags: coords,
          },
          {
            hint: 'd1 = p1 to p2: dx = −1, dy = −3, so 1 + 9 = 10.',
            tags: coords,
            nodes: { p1: 'current', p2: 'current' },
            edges: [now('p1', 'p2')],
            board: [{ label: 'd1', value: '10', tone: 'pink' }],
          },
          {
            hint: 'd2 = p1 to p3: dx = −2, dy = −1, so 4 + 1 = 5.',
            tags: coords,
            nodes: { p1: 'current', p3: 'current' },
            edges: [{ from: 'p1', to: 'p2', tone: 'faint' }, now('p1', 'p3')],
            board: [
              { label: 'd1', value: '10' },
              { label: 'd2', value: '5', tone: 'pink' },
            ],
          },
          {
            hint: 'd3 = p1 to p4: dx = 1, dy = −2, so 1 + 4 = 5.',
            tags: coords,
            nodes: { p1: 'current', p4: 'current' },
            edges: [
              { from: 'p1', to: 'p2', tone: 'faint' },
              { from: 'p1', to: 'p3', tone: 'faint' },
              now('p1', 'p4'),
            ],
            board: [
              { label: 'd1', value: '10' },
              { label: 'd2', value: '5' },
              { label: 'd3', value: '5', tone: 'pink' },
            ],
          },
          {
            hint: 'Shortest of 10, 5, 5 is side = 5. Longest is diag = 10. side is not 0: go on.',
            tags: coords,
            nodes: { p1: 'current' },
            edges: [diag('p1', 'p2'), side('p1', 'p3'), side('p1', 'p4')],
            board: [
              { label: 'side', value: 'min = 5', tone: 'blue' },
              { label: 'diag', value: 'max = 10', tone: 'orange' },
            ],
          },
        ],
      },
    },
    {
      id: 'the-rest',
      label: 'The other three',
      title: 'Measure the other three strings',
      tone: 'green',
      body: [
        'Three strings do not touch p1: p2–p3, p2–p4 and p3–p4. Measure them the same way.',
        'Each one comes out as either the [[blue|side]] length 5 or the [[orange|diagonal]] length 10.',
      ],
      note: 'Six strings in all: 4 pins, and each pair of pins gets one string.',
      scene: {
        ...tilted,
        headline: 'd4, d5, d6 between the other pins',
        frames: [
          {
            hint: 'd4 = p2 to p3: dx = −1, dy = 2, so 1 + 4 = 5. Same as the side.',
            tags: coords,
            nodes: { p2: 'current', p3: 'current' },
            edges: [diag('p1', 'p2'), side('p1', 'p3'), side('p1', 'p4'), now('p2', 'p3')],
            board: [
              { label: 'side', value: '5', tone: 'blue' },
              { label: 'diag', value: '10', tone: 'orange' },
              { label: 'd4', value: '5', tone: 'pink' },
            ],
          },
          {
            hint: 'd5 = p2 to p4: dx = 2, dy = 1, so 4 + 1 = 5. Another side.',
            tags: coords,
            nodes: { p2: 'current', p4: 'current' },
            edges: [
              diag('p1', 'p2'),
              side('p1', 'p3'),
              side('p1', 'p4'),
              side('p2', 'p3'),
              now('p2', 'p4'),
            ],
            board: [
              { label: 'side', value: '5', tone: 'blue' },
              { label: 'diag', value: '10', tone: 'orange' },
              { label: 'd5', value: '5', tone: 'pink' },
            ],
          },
          {
            hint: 'd6 = p3 to p4: dx = 3, dy = −1, so 9 + 1 = 10. The second diagonal.',
            tags: coords,
            nodes: { p3: 'current', p4: 'current' },
            edges: [
              diag('p1', 'p2'),
              side('p1', 'p3'),
              side('p1', 'p4'),
              side('p2', 'p3'),
              side('p2', 'p4'),
              now('p3', 'p4'),
            ],
            board: [
              { label: 'side', value: '5', tone: 'blue' },
              { label: 'diag', value: '10', tone: 'orange' },
              { label: 'd6', value: '10', tone: 'pink' },
            ],
          },
          {
            hint: 'All six strings: four blue ones of 5, two orange ones of 10.',
            tags: coords,
            edges: allSix,
            board: [
              { label: 'sides', value: '5, 5, 5, 5', tone: 'blue' },
              { label: 'diagonals', value: '10, 10', tone: 'orange' },
            ],
          },
        ],
      },
    },
    {
      id: 'tally',
      label: 'The tally',
      title: 'Count how often each length shows up',
      tone: 'purple',
      body: [
        'Line up the six squared lengths and count them: how many are the [[blue|side]] length, how many are the [[orange|diagonal]] length?',
        'A square needs exactly **4** sides, **2** diagonals, and the two lengths must differ.',
      ],
      note: 'The code keeps the tally in a map from length to count.',
      scene: {
        kind: 'array',
        headline: 'Six lengths: d1 to d6',
        showIndex: false,
        rows: [{ label: 'length²', values: [10, 5, 5, 5, 5, 10] }],
        frames: [
          {
            hint: 'Start: the six squared lengths d1, d2, d3, d4, d5, d6.',
            board: [
              { label: 'side', value: '5', tone: 'blue' },
              { label: 'diag', value: '10', tone: 'orange' },
            ],
          },
          {
            hint: 'Lengths equal to side (5): d2, d3, d4, d5. That makes 4.',
            marks: [{ from: 1, to: 4, tone: 'blue', style: 'fill' }],
            strip: { label: 'tally', items: ['5:4'] },
            board: [{ label: 'counts[5]', value: '4 ✓', tone: 'blue' }],
          },
          {
            hint: 'Lengths equal to diag (10): d1 and d6. That makes 2.',
            marks: [
              { from: 1, to: 4, tone: 'blue', style: 'fill' },
              { from: 0, tone: 'orange', style: 'fill' },
              { from: 5, tone: 'orange', style: 'fill' },
            ],
            strip: { label: 'tally', items: ['5:4', '10:2'] },
            board: [
              { label: 'counts[5]', value: '4 ✓', tone: 'blue' },
              { label: 'counts[10]', value: '2 ✓', tone: 'orange' },
              { label: 'side ≠ diag', value: '5 ≠ 10 ✓', tone: 'green' },
            ],
            say: { text: '4 sides, 2 diagonals, different: a square!', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'diamond',
      label: 'The diamond trap',
      title: 'A diamond fails the diagonal count',
      tone: 'red',
      body: [
        'Try a squashed diamond: (0, 0), (2, 1), (3, 3), (1, 2). Its four sides all measure 5, so "equal sides" would wrongly say yes.',
        'But its diagonals are different: 18 and 2. The diag length 18 shows up only [[red|once]], not twice, so the answer is false.',
      ],
      note: 'From p1 the strings are 5, 18, 5, so side = 5 and diag = 18. Tally: 5 four times, 18 once, 2 once.',
      scene: {
        ...rhombus,
        headline: 'Four equal sides, uneven diagonals',
        frames: [
          {
            hint: 'Four sides of 5 (blue). The long diagonal p1–p3 is 18, the short one p2–p4 is 2.',
            tags: { p1: '(0,0)', p2: '(2,1)', p3: '(3,3)', p4: '(1,2)' },
            edges: [
              side('p1', 'p2'),
              side('p1', 'p4'),
              side('p2', 'p3'),
              side('p3', 'p4'),
              diag('p1', 'p3'),
              { from: 'p2', to: 'p4', tone: 'red', style: 'bold' },
            ],
            board: [
              { label: 'side', value: '5 (×4)', tone: 'blue' },
              { label: 'diag', value: '18 (×1)', tone: 'orange' },
              { label: 'other', value: '2 (×1)', tone: 'red' },
            ],
          },
          {
            hint: 'counts[5] = 4 passes, but counts[18] = 1, not 2. Not a square.',
            tags: { p1: '(0,0)', p2: '(2,1)', p3: '(3,3)', p4: '(1,2)' },
            edges: [
              side('p1', 'p2'),
              side('p1', 'p4'),
              side('p2', 'p3'),
              side('p3', 'p4'),
              diag('p1', 'p3'),
              { from: 'p2', to: 'p4', tone: 'red', style: 'cross' },
            ],
            board: [
              { label: 'counts[5]', value: '4 ✓', tone: 'blue' },
              { label: 'counts[18]', value: '1 ✗', tone: 'orange' },
              { label: 'answer', value: 'false', tone: 'pink' },
            ],
            say: { text: 'equal sides alone would have said yes', tone: 'red' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Our four pins make a square',
      tone: 'pink',
      body: [
        'For the map pins: four strings of squared length [[blue|5]], two of [[orange|10]], and 5 ≠ 10. The answer is **true**: a tilted square.',
      ],
      note: 'Answer: true. Each side is √5 long, and each diagonal is √10, which is √2 times a side.',
      scene: {
        ...tilted,
        headline: 'Tilted square: sides 5, diagonals 10',
        frames: [
          {
            hint: 'Four equal blue sides, two equal orange diagonals.',
            tags: coords,
            nodes: { p1: 'done', p2: 'done', p3: 'done', p4: 'done' },
            edges: allSix,
            board: [{ label: 'answer', value: 'true', tone: 'pink' }],
            say: { text: '4 × 5 and 2 × 10 ✓', tone: 'green' },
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
        'distPoint is the squared string length. d1 to d3 are p1’s strings, giving side and diag; d4 to d6 are the rest. The counts map is the tally.',
      ],
      note: 'Duplicate pins make side 0, and the early return catches that.',
      scene: {
        kind: 'code',
        code: 'type Point struct {\n\tX, Y int\n}\n\nfunc distPoint(p1, p2 Point) int {\n\tdx := p1.X - p2.X\n\tdy := p1.Y - p2.Y\n\treturn dx*dx + dy*dy\n}\n\nfunc isSquare(p1, p2, p3, p4 Point) bool {\n\td1 := distPoint(p1, p2)\n\td2 := distPoint(p1, p3)\n\td3 := distPoint(p1, p4)\n\t// p1 ends two sides and one diagonal, whatever order the points arrive in.\n\tside := min(d1, d2, d3)\n\tdiag := max(d1, d2, d3)\n\tif side == 0 {\n\t\treturn false\n\t}\n\td4 := distPoint(p2, p3)\n\td5 := distPoint(p2, p4)\n\td6 := distPoint(p3, p4)\n\tpairs := []int{d1, d2, d3, d4, d5, d6}\n\tcounts := make(map[int]int)\n\tfor _, d := range pairs {\n\t\tcounts[d]++\n\t}\n\treturn counts[side] == 4 && counts[diag] == 2 && side != diag\n}\n',
        notes: [
          {
            match: 'dx := p1.X - p2.X',
            note: 'how far across',
            tone: 'orange',
            role: 'setup',
            why: 'p1 (1, 0) to p3 (3, 1) is 2 across.',
          },
          {
            match: 'dy := p1.Y - p2.Y',
            note: 'how far up or down',
            tone: 'orange',
            role: 'setup',
            why: '…and 1 up.',
          },
          {
            match: 'return dx*dx + dy*dy',
            note: 'squared length: no square root',
            tone: 'orange',
            role: 'result',
            why: 'Equal strings have equal squared lengths, and whole numbers stay whole: 2 × 2 + 1 × 1 = 5.',
          },
          {
            match: 'd1 := distPoint(p1, p2)',
            note: 'p1’s three strings',
            tone: 'pink',
            role: 'recurse',
            why: 'p1 to p2 is 1 + 9 = 10.',
          },
          {
            match: 'd2 := distPoint(p1, p3)',
            note: 'p1 to p3',
            tone: 'pink',
            role: 'recurse',
            why: 'p1 to p3 is 4 + 1 = 5.',
          },
          {
            match: 'd3 := distPoint(p1, p4)',
            note: 'p1 to p4',
            tone: 'pink',
            role: 'recurse',
            why: 'p1 to p4 is 1 + 4 = 5.',
          },
          {
            match: 'side := min(d1, d2, d3)',
            note: 'shortest from p1 = side',
            tone: 'blue',
            role: 'setup',
            why: 'p1 ends two sides and one diagonal, whatever the order — so the shortest must be a side: 5.',
          },
          {
            match: 'diag := max(d1, d2, d3)',
            note: 'longest from p1 = diagonal',
            tone: 'orange',
            role: 'setup',
            why: 'The longest of p1’s strings must be the diagonal: 10.',
          },
          {
            match: 'if side == 0',
            note: 'two pins on one spot',
            tone: 'red',
            role: 'guard',
            why: 'A zero-length side means pins on top of each other — that is a point, not a square.',
          },
          {
            match: 'return false',
            note: 'not a square',
            tone: 'red',
            role: 'result',
            why: 'Four pins on fewer spots can’t be four corners.',
          },
          {
            match: 'd4 := distPoint(p2, p3)',
            note: 'the other three strings',
            tone: 'green',
            role: 'recurse',
            why: 'p2 to p3 is 1 + 4 = 5.',
          },
          {
            match: 'd5 := distPoint(p2, p4)',
            note: 'p2 to p4',
            tone: 'green',
            role: 'recurse',
            why: 'p2 to p4 is 4 + 1 = 5.',
          },
          {
            match: 'd6 := distPoint(p3, p4)',
            note: 'p3 to p4',
            tone: 'green',
            role: 'recurse',
            why: 'p3 to p4 is 9 + 1 = 10.',
          },
          {
            match: 'pairs := []int{d1, d2, d3, d4, d5, d6}',
            note: 'all six squared lengths',
            tone: 'purple',
            role: 'setup',
            why: 'Every pair of pins: 10, 5, 5, 5, 5, 10.',
          },
          {
            match: 'counts := make(map[int]int)',
            note: 'a tally per length',
            tone: 'purple',
            role: 'setup',
            why: 'We count how often each length shows up.',
          },
          {
            match: 'for _, d := range pairs',
            note: 'count each string',
            tone: 'purple',
            role: 'loop',
            why: 'All six strings go into the tally.',
          },
          {
            match: 'counts[d]++',
            note: 'the tally',
            tone: 'purple',
            role: 'update',
            why: 'The tally ends as 5 → 4 times and 10 → 2 times.',
          },
          {
            match: 'return counts[side] == 4',
            note: '4 sides, 2 diagonals, not equal',
            tone: 'green',
            role: 'result',
            why: 'A diamond has 4 equal sides but its diagonals differ; only a square passes all three: [[green|true]].',
          },
        ],
        cost: {
          time: 'always 6 strings and 6 tally steps → O(1)',
          space: 'a tally of at most 6 lengths → O(1)',
        },
      },
    },
  ],
};

export default spec;
