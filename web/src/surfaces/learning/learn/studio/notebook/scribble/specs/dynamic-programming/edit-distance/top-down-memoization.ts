import type { GridScene, ScribbleSpec, SpecCell } from '../../../spec/scribbleSpec';

/*
 * Example (same as the reference): word1 = "tea", word2 = "eat" → 2.
 * Box (i, j) = fewest moves to turn the rest of TEA from magnet i into the rest
 * of EAT from letter j. Edges (i = 3 or j = 3) are answered on the spot.
 * The Go variant, run instrumented (Go asks diagonal, then down, then right):
 *   ask (0,0) → ask (1,1) → ask (2,2): 1 + min(0, 1, 1) = 1, write
 *   (1,1) asks (2,1): A = A → (3,2) = 1, write 1
 *   (1,1) asks (1,2): 1 + min(1, hit (2,2) = 1, 2) = 2, write
 *   (1,1) = 1 + min(1, 1, 2) = 2, write
 *   (0,0) asks (1,0): E = E → hit (2,1) = 1, write 1
 *   (0,0) asks (0,1): hit (1,2) = 2, hit (1,1) = 2, asks (0,2): T = T → (1,3) = 2, write 2
 *   (0,1) = 1 + min(2, 2, 2) = 3, write · (0,0) = 1 + min(2, 1, 3) = 2, write → answer 2.
 * Box (2,0) is never asked. 19 calls; plain recursion makes 42.
 * Plain → memo calls: 10 vs 10 different letters 12,146,179 → 301; 12 vs 12: 377,393,953 → 433.
 */

const _ = '';

const labels: Pick<GridScene, 'rowLabels' | 'colLabels'> = {
  rowLabels: ['TEA', 'EA', 'A', '·'],
  colLabels: ['EAT', 'AT', 'T', '·'],
};

const edges: SpecCell[][] = [
  [_, _, _, 3],
  [_, _, _, 2],
  [_, _, _, 1],
  [3, 2, 1, 0],
];

/** The table with these boxes filled in: [row, col, value]. */
const fill = (...boxes: [number, number, number][]): SpecCell[][] => {
  const table = edges.map((row) => [...row]);
  for (const [r, c, v] of boxes) table[r]![c] = v;
  return table;
};

const afterDive = fill([2, 2, 1], [2, 1, 1], [1, 2, 2], [1, 1, 2]);
const done = fill(
  [2, 2, 1],
  [2, 1, 1],
  [1, 2, 2],
  [1, 1, 2],
  [1, 0, 1],
  [0, 2, 2],
  [0, 1, 3],
  [0, 0, 2],
);

const stack = (...items: string[]) => ({ label: 'stack', items });

const spec: ScribbleSpec = {
  itemId: 'edit-distance',
  solution: {
    approachId: 'top-down-memoization',
    label: 'Top-down memoization',
    file: 'variants/top-down-dp.go',
  },
  title: 'Edit Distance by asking and remembering',
  kicker: 'Ask the whole question, TEA → EAT, and write down every smaller answer you need',
  steps: [
    {
      id: 'story',
      label: 'The magnets',
      title: 'Turn TEA into EAT',
      tone: 'teal',
      body: [
        'Fridge magnets spell [[teal|T E A]]. Your little sister wants them to spell [[pink|E A T]] instead.',
        'Each move costs 1: [[orange|pull a magnet off]], [[green|stick a new one on]], or [[purple|swap one letter for another]]. What is the fewest number of moves?',
      ],
      note: 'Sliding magnets around is not allowed — only off, on, or swap.',
      scene: {
        kind: 'story',
        headline: 'Fewest moves from TEA to EAT?',
        props: [
          { icon: 'letters', label: 'TEA', sub: 'on the fridge', tone: 'teal' },
          { icon: 'puzzle', label: 'Three moves', sub: 'off · on · swap', tone: 'orange' },
          { icon: 'letters', label: 'EAT', sub: 'what she wants', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'This time: ask the big question first, then smaller ones.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Fill every box, or ask and remember?',
      tone: 'pink',
      body: [
        'The main way fills a table from the **small end**: no letters yet, then one letter, then two… row by row, until the corner holds the answer.',
        'This way starts with the **whole** question, TEA → EAT, and asks smaller questions only when it needs them. A [[green|notebook]] (a memo) keeps every answer, so no question is worked out twice.',
      ],
      note: 'Both do at most one quick check per pair of letter spots: O(m × n).',
      scene: {
        kind: 'cards',
        headline: 'Two orders for the same table',
        cards: [
          {
            title: 'Fill the table',
            lines: ['start from empty words', 'fill every box in order', 'the main way'],
            value: 'every box',
            tone: 'blue',
            icon: 'chart',
          },
          {
            title: 'Ask, remember',
            lines: ['ask the whole question', 'it asks smaller ones', 'write each answer down'],
            value: 'only asked',
            tone: 'green',
            icon: 'book',
            wins: true,
          },
        ],
        footer: 'Same rule, same answer. Here we follow asking first.',
      },
    },
    {
      id: 'the-rest',
      label: 'Fix the rest',
      title: 'Each box: fix the rest of the word',
      tone: 'orange',
      body: [
        'Each box means: fewest moves to turn **the rest** of TEA (from one magnet on) into **the rest** of EAT (from one letter on). Row · means no magnets left; column · means nothing left to spell.',
        'From a box, deal with the front magnet: [[orange|pull it off]] (down), [[green|stick the front letter on]] (right), or [[purple|swap]] (diagonal) — free if they already match.',
      ],
      note: 'The top-left box, TEA → EAT, is the whole question.',
      scene: {
        kind: 'grid',
        headline: 'Box = moves to fix the rest',
        ...labels,
        cells: edges,
        frames: [
          {
            hint: 'Top-left: all of TEA → all of EAT. That is the question we ask first.',
            marks: [{ r: 0, c: 0, tone: 'pink', style: 'ring' }],
            say: { text: 'start here', tone: 'pink' },
          },
          {
            hint: 'Edges are instant: bottom row, stick on the rest; right column, pull off the rest.',
            marks: [
              { r: 3, c: 0, c2: 3, tone: 'green', style: 'fill' },
              { r: 0, c: 3, r2: 2, tone: 'orange', style: 'fill' },
            ],
          },
          {
            hint: 'From TEA → EAT: pull T off (↓), stick E on (→), or swap T for E (↘). 1 + the cheapest.',
            marks: [{ r: 0, c: 0, tone: 'pink', style: 'ring' }],
            arrows: [
              { from: [0, 0], to: [1, 0], tone: 'orange', label: 'off' },
              { from: [0, 0], to: [0, 1], tone: 'green', label: 'on' },
              { from: [0, 0], to: [1, 1], tone: 'purple', label: 'swap' },
            ],
            board: [
              { label: '↓ off', value: 'EA → EAT', tone: 'orange' },
              { label: '→ on', value: 'TEA → AT', tone: 'green' },
              { label: '↘ swap', value: 'EA → AT', tone: 'purple' },
            ],
          },
        ],
      },
    },
    {
      id: 'dive',
      label: 'Ask down',
      title: 'Ask, and keep asking',
      tone: 'blue',
      body: [
        'TEA → EAT can’t be answered yet, so it asks a smaller box and waits. Waiting boxes pile up on a [[purple|stack]], newest on top. Go asks the diagonal first, then down, then right.',
        'When a box gets all its answers, it writes its own answer in the [[green|notebook]] — the table.',
      ],
      note: 'A green ring is a notebook hit: a box asked again, answered by a look.',
      scene: {
        kind: 'grid',
        headline: 'Diagonal first, then down, then right',
        ...labels,
        cells: edges,
        frames: [
          {
            hint: 'Ask TEA → EAT: T ≠ E, so it needs all three neighbours. It asks the diagonal first.',
            marks: [{ r: 0, c: 0, tone: 'blue', style: 'ring' }],
            arrows: [{ from: [0, 0], to: [1, 1], tone: 'purple', label: 'asks' }],
            strip: stack('0,0'),
            board: [{ label: 'box', value: 'TEA → EAT' }],
          },
          {
            hint: 'Ask EA → AT: E ≠ A. It asks its own diagonal, A → T, and waits too.',
            marks: [{ r: 1, c: 1, tone: 'blue', style: 'ring' }],
            arrows: [{ from: [1, 1], to: [2, 2], tone: 'purple', label: 'asks' }],
            strip: stack('0,0', '1,1'),
            board: [{ label: 'box', value: 'EA → AT' }],
          },
          {
            hint: 'A → T: A ≠ T. Its neighbours are edges: 0, 1, 1. So 1 + 0 = 1. Write it down.',
            values: fill([2, 2, 1]),
            marks: [{ r: 2, c: 2, tone: 'orange', style: 'fill' }],
            arrows: [
              { from: [3, 3], to: [2, 2], tone: 'purple' },
              { from: [3, 2], to: [2, 2], tone: 'orange' },
              { from: [2, 3], to: [2, 2], tone: 'green' },
            ],
            strip: stack('0,0', '1,1', '2,2'),
            board: [
              { label: 'box', value: 'A → T' },
              { label: 'writes', value: '1 + min(0, 1, 1) = 1', tone: 'orange' },
            ],
          },
          {
            hint: 'EA → AT now asks down: A → AT. A = A, so take the diagonal for free: 1.',
            values: fill([2, 2, 1], [2, 1, 1]),
            marks: [{ r: 2, c: 1, tone: 'orange', style: 'fill' }],
            arrows: [{ from: [3, 2], to: [2, 1], tone: 'purple', label: 'free' }],
            strip: stack('0,0', '1,1', '2,1'),
            board: [
              { label: 'box', value: 'A → AT' },
              { label: 'writes', value: 'A = A → 1', tone: 'orange' },
            ],
          },
          {
            hint: 'Then right: EA → T. E ≠ T. Diagonal 1, down is A → T — in the notebook: 1! Right 2.',
            values: fill([2, 2, 1], [2, 1, 1], [1, 2, 2]),
            marks: [
              { r: 1, c: 2, tone: 'orange', style: 'fill' },
              { r: 2, c: 2, tone: 'green', style: 'ring' },
            ],
            arrows: [
              { from: [2, 3], to: [1, 2], tone: 'purple' },
              { from: [2, 2], to: [1, 2], tone: 'orange' },
              { from: [1, 3], to: [1, 2], tone: 'green' },
            ],
            strip: stack('0,0', '1,1', '1,2'),
            board: [
              { label: 'box', value: 'EA → T' },
              { label: 'writes', value: '1 + min(1, 1, 2) = 2', tone: 'orange' },
            ],
          },
          {
            hint: 'EA → AT has all three now: 1, 1, 2. So 1 + 1 = 2. Write it, and hand it up.',
            values: afterDive,
            marks: [{ r: 1, c: 1, tone: 'orange', style: 'fill' }],
            arrows: [
              { from: [2, 2], to: [1, 1], tone: 'purple' },
              { from: [2, 1], to: [1, 1], tone: 'orange' },
              { from: [1, 2], to: [1, 1], tone: 'green' },
            ],
            strip: stack('0,0', '1,1'),
            board: [
              { label: 'box', value: 'EA → AT' },
              { label: 'writes', value: '1 + min(1, 1, 2) = 2', tone: 'orange' },
            ],
          },
        ],
      },
    },
    {
      id: 'finish',
      label: 'Back to the top',
      title: 'Back at the top-left box',
      tone: 'green',
      body: [
        'TEA → EAT got its diagonal answer: 2. Now it asks down, then right — and the notebook answers most of those questions straight away.',
      ],
      note: 'Three notebook hits here: answers worked out once, read again for free.',
      scene: {
        kind: 'grid',
        headline: 'The notebook pays off',
        ...labels,
        cells: afterDive,
        frames: [
          {
            hint: 'Where we left off: four boxes written. TEA → EAT has its diagonal (2) and asks down next.',
            marks: [
              { r: 0, c: 0, tone: 'blue', style: 'ring' },
              { r: 1, c: 1, tone: 'purple', style: 'ring' },
            ],
            strip: stack('0,0'),
            board: [{ label: 'box', value: 'TEA → EAT' }],
          },
          {
            hint: 'Down: EA → EAT. E = E, so take the diagonal for free — A → AT, in the notebook: 1.',
            values: fill([2, 2, 1], [2, 1, 1], [1, 2, 2], [1, 1, 2], [1, 0, 1]),
            marks: [
              { r: 1, c: 0, tone: 'orange', style: 'fill' },
              { r: 2, c: 1, tone: 'green', style: 'ring' },
            ],
            arrows: [{ from: [2, 1], to: [1, 0], tone: 'purple', label: 'free' }],
            strip: stack('0,0', '1,0'),
            board: [
              { label: 'box', value: 'EA → EAT' },
              { label: 'writes', value: 'E = E → 1', tone: 'orange' },
            ],
          },
          {
            hint: 'Right: TEA → AT. T ≠ A. Diagonal and down are notebook hits (2 and 2). It asks right.',
            marks: [
              { r: 0, c: 1, tone: 'blue', style: 'ring' },
              { r: 1, c: 2, tone: 'green', style: 'ring' },
              { r: 1, c: 1, tone: 'green', style: 'ring' },
            ],
            arrows: [{ from: [0, 1], to: [0, 2], tone: 'green', label: 'asks' }],
            strip: stack('0,0', '0,1'),
            board: [{ label: 'box', value: 'TEA → AT' }],
          },
          {
            hint: 'TEA → T: T = T, so take the diagonal for free — EA → nothing, an edge: 2.',
            values: fill([2, 2, 1], [2, 1, 1], [1, 2, 2], [1, 1, 2], [1, 0, 1], [0, 2, 2]),
            marks: [{ r: 0, c: 2, tone: 'orange', style: 'fill' }],
            arrows: [{ from: [1, 3], to: [0, 2], tone: 'purple', label: 'free' }],
            strip: stack('0,0', '0,1', '0,2'),
            board: [
              { label: 'box', value: 'TEA → T' },
              { label: 'writes', value: 'T = T → 2', tone: 'orange' },
            ],
          },
          {
            hint: 'TEA → AT has all three: 2, 2, 2. So 1 + 2 = 3.',
            values: fill(
              [2, 2, 1],
              [2, 1, 1],
              [1, 2, 2],
              [1, 1, 2],
              [1, 0, 1],
              [0, 2, 2],
              [0, 1, 3],
            ),
            marks: [{ r: 0, c: 1, tone: 'orange', style: 'fill' }],
            arrows: [
              { from: [1, 2], to: [0, 1], tone: 'purple' },
              { from: [1, 1], to: [0, 1], tone: 'orange' },
              { from: [0, 2], to: [0, 1], tone: 'green' },
            ],
            strip: stack('0,0', '0,1'),
            board: [
              { label: 'box', value: 'TEA → AT' },
              { label: 'writes', value: '1 + min(2, 2, 2) = 3', tone: 'orange' },
            ],
          },
          {
            hint: 'TEA → EAT: diagonal 2, down 1, right 3. So 1 + 1 = 2. TEA → EAT takes 2 moves!',
            values: done,
            marks: [
              { r: 0, c: 0, tone: 'pink', style: 'fill' },
              { r: 0, c: 0, tone: 'pink', style: 'ring' },
            ],
            arrows: [
              { from: [1, 1], to: [0, 0], tone: 'purple' },
              { from: [1, 0], to: [0, 0], tone: 'orange' },
              { from: [0, 1], to: [0, 0], tone: 'green' },
            ],
            strip: stack('0,0'),
            board: [
              { label: 'box', value: 'TEA → EAT' },
              { label: 'writes', value: '1 + min(2, 1, 3) = 2', tone: 'pink' },
            ],
            say: { text: 'TEA → EAT in 2 moves', tone: 'pink' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Read the answer — and the plan',
      tone: 'pink',
      body: [
        'The top-left box says [[pink|2]]. Follow where its number came from and you get the plan: [[orange|pull T off]], keep E and A, [[green|stick T on the end]].',
        'And look at A → EAT: nobody ever asked it, so it was never worked out. The table way fills that box anyway.',
      ],
      note: 'Answer: 2 moves. TEA → EA → EAT.',
      scene: {
        kind: 'grid',
        headline: 'Follow the 2 to the bottom-right',
        ...labels,
        cells: done,
        frames: [
          {
            hint: 'The 2 came from below (1 + 1): pull the T off. Now EA → EAT.',
            marks: [{ r: 0, c: 0, tone: 'pink', style: 'ring' }],
            arrows: [{ from: [0, 0], to: [1, 0], tone: 'orange', label: 'T off' }],
          },
          {
            hint: 'E = E, then A = A: two free diagonals. Now no magnets are left, and T is still to spell.',
            marks: [{ r: 0, c: 0, tone: 'pink', style: 'ring' }],
            path: {
              cells: [
                [0, 0],
                [1, 0],
                [2, 1],
                [3, 2],
              ],
              tone: 'teal',
            },
          },
          {
            hint: 'Bottom row: stick T on the end. Bottom-right is 0 — nothing left to fix. Done.',
            marks: [{ r: 0, c: 0, tone: 'pink', style: 'ring' }],
            path: {
              cells: [
                [0, 0],
                [1, 0],
                [2, 1],
                [3, 2],
                [3, 3],
              ],
              tone: 'teal',
            },
            arrows: [{ from: [3, 2], to: [3, 3], tone: 'green', label: 'T on' }],
            board: [
              { label: 'plan', value: 'T off, T on', tone: 'teal' },
              { label: 'answer', value: '2', tone: 'pink' },
            ],
          },
          {
            hint: 'A → EAT stayed blank: no question ever needed it, so it was never worked out.',
            marks: [{ r: 2, c: 0, tone: 'faint', style: 'ring' }],
            board: [{ label: 'written', value: '8 of 9 boxes', tone: 'green' }],
            say: { text: 'asking only works out what it needs', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'cost',
      label: 'Why the notebook',
      title: 'What the notebook saves',
      tone: 'purple',
      body: [
        'Without a notebook, a box asked twice is worked out twice — with everything under it. The repeats snowball as the words grow.',
        'With it, each box is worked out once, and every later ask is a look. The price: the notebook, plus a stack of waiting boxes.',
      ],
      note: 'Calls count every ask, including edge boxes and notebook hits.',
      scene: {
        kind: 'growth',
        headline: 'Calls: no notebook → notebook',
        rows: [
          { left: 'TEA → EAT', right: '42 → 19' },
          { left: '10 letters', right: '12,146,179 → 301' },
          { left: '12 letters', right: '377,393,953 → 433' },
        ],
        mood: 'happy',
        footer: 'The 10- and 12-letter pairs share no letters at all.',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'btEditDistance(i, j) is one box: the rest of word1 from i, into the rest of word2 from j. memo is the notebook, keyed by the box’s (i, j).',
      ],
      note: 'Go works out the three calls left to right: diagonal, then down, then right.',
      scene: {
        kind: 'code',
        code: 'func minDistanceMemo(word1, word2 string) int {\n\tmemo := map[[2]int]int{}\n\treturn btEditDistance(word1, word2, 0, 0, memo)\n}\n\nfunc btEditDistance(word1, word2 string, i, j int, memo map[[2]int]int) int {\n\tif i == len(word1) {\n\t\treturn len(word2) - j\n\t}\n\tif j == len(word2) {\n\t\treturn len(word1) - i\n\t}\n\tkey := [2]int{i, j}\n\tif v, ok := memo[key]; ok {\n\t\treturn v\n\t}\n\tif word1[i] == word2[j] {\n\t\tmemo[key] = btEditDistance(word1, word2, i+1, j+1, memo)\n\t\treturn memo[key]\n\t}\n\tmemo[key] = 1 + min(\n\t\tbtEditDistance(word1, word2, i+1, j+1, memo),\n\t\tmin(btEditDistance(word1, word2, i+1, j, memo), btEditDistance(word1, word2, i, j+1, memo)),\n\t)\n\treturn memo[key]\n}\n',
        notes: [
          {
            match: 'memo := map[[2]int]int{}',
            note: 'the notebook: (i, j) → moves',
            tone: 'green',
            role: 'setup',
            why: 'Boxes like (2,1) and (1,2) get asked by several neighbours; the notebook turns 42 plain calls into 19 on TEA → EAT.',
          },
          {
            match: 'return btEditDistance(word1, word2, 0, 0, memo)',
            note: 'ask the whole question: box (0, 0)',
            tone: 'pink',
            role: 'recurse',
            why: 'Box (0,0) means "all of TEA into all of EAT" — top-down asks it first and lets it ask only the boxes it needs.',
          },
          {
            match: 'if i == len(word1)',
            note: 'no magnets left…',
            tone: 'green',
            role: 'guard',
            why: 'An edge box: TEA is used up, so the answer is known without asking anyone else.',
          },
          {
            match: 'return len(word2) - j',
            note: '…stick on every letter still to spell',
            tone: 'green',
            role: 'result',
            why: 'Each letter of EAT still unspelled needs one stick-on move, so the count is how many are left.',
          },
          {
            match: 'if j == len(word2)',
            note: 'nothing left to spell…',
            tone: 'orange',
            role: 'guard',
            why: 'The other edge: EAT is fully spelled, so the only moves left are pull-offs.',
          },
          {
            match: 'return len(word1) - i',
            note: '…pull off every magnet left',
            tone: 'orange',
            role: 'result',
            why: 'Every TEA magnet still on the fridge must come off, one move each.',
          },
          {
            match: 'key := [2]int{i, j}',
            note: 'the box’s name in the notebook',
            tone: 'green',
            role: 'setup',
            why: 'Two fingers (i, j) pin down one box, so the pair is the notebook key.',
          },
          {
            match: 'if v, ok := memo[key]',
            note: 'asked before? read the notebook',
            tone: 'green',
            role: 'lookup',
            why: 'When (1,2) asks (2,2) again, the 1 is already written — no second climb down that branch.',
          },
          {
            match: 'return v',
            note: 'hand back the written moves',
            tone: 'green',
            role: 'result',
            why: 'A hit ends the call: (1,2) gets 1 for box (2,2) without asking its three neighbours again.',
          },
          {
            match: 'if word1[i] == word2[j]',
            note: 'front magnet = front letter?',
            tone: 'purple',
            role: 'compare',
            why: 'Matching fronts cost nothing to keep, so this box can skip the three-move choice.',
          },
          {
            match: 'memo[key] = btEditDistance(word1, word2, i+1, j+1, memo)',
            note: 'match: the diagonal, for free',
            tone: 'purple',
            role: 'store',
            why: 'Like A = A at (2,1): both fingers step on and the box copies its diagonal neighbour, adding 0 moves.',
          },
          {
            match: 'return memo[key]',
            note: 'hand the answer back up',
            tone: 'blue',
            role: 'result',
            why: 'The free answer goes back to the box that asked, already saved for any later ask.',
          },
          {
            match: 'memo[key] = 1 + min(',
            note: '1 + the cheapest of three moves',
            tone: 'blue',
            role: 'store',
            why: 'Fronts differ, so one move must happen now; the box pays 1 plus the best box that move leads to, and writes it down.',
          },
          {
            match: 'btEditDistance(word1, word2, i+1, j+1, memo),',
            note: 'swap: the diagonal, asked first',
            tone: 'purple',
            role: 'recurse',
            why: 'Swapping the front magnet fixes one letter of each word, so both fingers step on.',
          },
          {
            match: 'min(btEditDistance(word1, word2, i+1, j, memo)',
            note: 'then pull off (down), then stick on (right)',
            tone: 'orange',
            role: 'recurse',
            why: 'Pull-off moves only the TEA finger; stick-on moves only the EAT finger. Top-down asks just the boxes reached — (2,0) never is.',
          },
          {
            match: 'return memo[key]',
            note: 'hand the saved answer back up',
            tone: 'blue',
            role: 'result',
            why: 'The box that asked gets the count, already written for later asks; at the top, box (0,0) hands back [[pink|2]].',
          },
        ],
        cost: {
          time: 'each (i, j) box worked out once → O(m × n)',
          space: 'the notebook, up to m × n boxes → O(m × n)',
        },
      },
    },
  ],
};

export default spec;
