import type { GridFrame, GridScene, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: add([1,1]) add([3,1]) add([1,3]) add([4,4]) count([3,3]) → 1,
 * add([3,1]) count([3,3]) → 2, count([1,1]) → 0. From the catalog solution:
 *   count([3,3]) #1: (1,1) far corner 1×1×1 = 1; (3,1) same x, skip; (1,3) 2 ≠ 0, skip;
 *                    (4,4) far corner 1×0×0 = 0 → 1.
 *   count([3,3]) #2: (1,1) 1×1×2 = 2; (4,4) 0 → 2.
 *   count([1,1]):    (1,1) same x; (3,1) 2 ≠ 0; (1,3) same x; (4,4) 1×0×0 = 0 → 0.
 * Grid: x = column 0–4, y = row label (4 at the top, 0 at the bottom), so the
 * dot (x, y) is cell [4 − y, x]. A cell shows how many coins sit on that dot.
 */

const _ = '';

/** The dot grid with these coins on it: [x, y, how many]. */
function coins(...stacks: [number, number, number][]): GridScene['cells'] {
  const cells: (string | number)[][] = Array.from({ length: 5 }, () => [_, _, _, _, _]);
  for (const [x, y, n] of stacks) cells[4 - y]![x] = n;
  return cells;
}

type Mark = NonNullable<GridFrame['marks']>[number];
type SpecInk = Mark['tone'];
const dot = (x: number, y: number, tone: SpecInk, style: Mark['style'] = 'ring'): Mark =>
  style ? { r: 4 - y, c: x, tone, style } : { r: 4 - y, c: x, tone };
const at = (x: number, y: number): [number, number] => [4 - y, x];

/** The square (3,3) (1,3) (1,1) (3,1), drawn corner to corner. */
const square: [number, number][] = [at(3, 3), at(1, 3), at(1, 1), at(3, 1), at(3, 3)];
const squareMarks = (rightTone: SpecInk): Mark[] => [
  dot(3, 3, 'purple'),
  dot(1, 1, 'pink'),
  dot(1, 3, 'green'),
  dot(3, 1, rightTone),
];

const dotGrid: Omit<GridScene, 'frames' | 'headline' | 'cells'> = {
  kind: 'grid',
  rowLabels: ['4', '3', '2', '1', '0'],
  colLabels: ['0', '1', '2', '3', '4'],
};

const fourCoins = coins([1, 1, 1], [3, 1, 1], [1, 3, 1], [4, 4, 1]);

const spec: ScribbleSpec = {
  itemId: 'prep-design-detect-squares',
  title: 'How Detect Squares works',
  kicker: 'Coins on a dot grid, a pointing friend, and one far corner',
  steps: [
    {
      id: 'story',
      label: 'Coins on dots',
      title: 'How many squares can you make?',
      tone: 'teal',
      body: [
        'You put [[orange|coins]] on the dots of a dot grid. Sometimes two coins land on the same dot and make a little stack.',
        'Then a friend points at a dot and asks: how many squares have **my dot** as one corner and **three coins** as the other three corners?',
      ],
      note: 'Squares sit straight (no tilting) and can’t be flat. A dot is written (x, y): x steps across, y steps up.',
      scene: {
        kind: 'story',
        headline: 'Coins on a dot grid',
        props: [
          { icon: 'coin', label: 'Coins', sub: 'add(point)', tone: 'orange' },
          { icon: 'map', label: 'Dot grid', sub: 'x across, y up', tone: 'teal' },
          { icon: 'magnifier', label: 'Friend', sub: 'count(point)', tone: 'purple' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'place', tone: 'orange' },
          { from: 2, to: 1, label: 'points at', tone: 'purple', dashed: true },
        ],
        footer: 'Answer: how many different squares.',
      },
    },
    {
      id: 'buttons',
      label: 'Two buttons',
      title: 'The grid has two buttons',
      tone: 'blue',
      body: [
        '[[orange|add(point)]] puts one more coin on that dot. A second coin on the same dot stacks on top.',
        '[[purple|count(point)]] answers how many squares use that dot plus three coins. Asking does **not** put a coin there.',
      ],
      note: 'Two coins on one dot are two different coins. Picking one or the other makes two different squares.',
      scene: {
        kind: 'cards',
        headline: 'Press a button, the grid answers',
        cards: [
          {
            title: 'add(point)',
            lines: ['one more coin on that dot', 'stacks are allowed'],
            tone: 'orange',
            icon: 'coin',
          },
          {
            title: 'count(point)',
            lines: ['squares using this dot', 'plus 3 coins as corners', 'adds no coin itself'],
            tone: 'purple',
            icon: 'magnifier',
          },
        ],
        footer: 'count only looks. It never changes the grid.',
      },
    },
    {
      id: 'slow-way',
      label: 'The slow way',
      title: 'Try every three coins?',
      tone: 'pink',
      body: [
        'Idea 1: pick any 3 coins, check whether they and the friend’s dot make a square, then try the next 3 coins.',
        'With 10 coins that is 120 groups. With 1,000 coins it is over 166 million groups, for a single question.',
      ],
      note: 'The groups explode because every coin teams up with every pair of other coins.',
      scene: {
        kind: 'growth',
        headline: 'Groups of 3 coins to try',
        rows: [
          { left: '10 coins', right: '120 groups' },
          { left: '100 coins', right: '161,700 groups' },
          { left: '1,000 coins', right: '166 million groups' },
        ],
        mood: 'dizzy',
        footer: 'And that is one count. We need a shortcut.',
      },
    },
    {
      id: 'far-corner',
      label: 'The far corner',
      title: 'One coin decides the whole square',
      tone: 'green',
      body: [
        'Smart idea: go through the coins once. Ask each coin: could **you** be the [[pink|far corner]], straight across the square from the friend’s dot?',
        'Only if it is as many steps across as it is up or down, and not 0. Then the square is fixed: its last two corners have no choice where to be.',
      ],
      note: 'One look per coin instead of one look per group of three. That is the whole trick.',
      scene: {
        ...dotGrid,
        headline: 'The friend points at (3, 3)',
        cells: coins([1, 1, 1], [3, 1, 1], [1, 3, 1]),
        frames: [
          {
            hint: 'Try the coin at (1, 1) as the far corner: 2 across and 2 down. Equal!',
            marks: [dot(3, 3, 'purple'), dot(1, 1, 'pink')],
            arrows: [{ from: at(3, 3), to: at(1, 1), tone: 'pink', label: 'far?' }],
            board: [
              { label: 'across', value: '2', tone: 'pink' },
              { label: 'down', value: '2', tone: 'pink' },
            ],
          },
          {
            hint: 'So the other corners must be (1, 3) and (3, 1). Both have a coin: a square!',
            marks: squareMarks('green'),
            path: { cells: square, tone: 'green' },
            board: [{ label: 'square', value: 'yes', tone: 'green' }],
          },
          {
            hint: '(1, 3) as the far corner? 2 across but 0 up. Not equal, so skip it.',
            marks: [dot(3, 3, 'purple'), dot(1, 3, 'red')],
            arrows: [{ from: at(3, 3), to: at(1, 3), tone: 'red', label: '0 up' }],
          },
          {
            hint: '(3, 1) as the far corner? 0 across. A square can’t be flat, so skip it.',
            marks: [dot(3, 3, 'purple'), dot(3, 1, 'red')],
            arrows: [{ from: at(3, 3), to: at(3, 1), tone: 'red', label: '0 across' }],
          },
        ],
      },
    },
    {
      id: 'walk-one',
      label: 'Four coins, one ask',
      title: 'Four coins, one question',
      tone: 'orange',
      body: [
        'Each frame is one button press, or one step inside count. The friend’s dot is circled [[purple|purple]]; the far corner being tried is [[pink|pink]].',
        'Corners that work are [[green|green]]. Coins that can’t be the far corner, and empty corners, are [[red|red]].',
      ],
      note: 'count multiplies the coins on the three corners. An empty corner has 0 coins, and anything × 0 = 0.',
      scene: {
        ...dotGrid,
        headline: 'A number = coins on that dot',
        cells: coins(),
        frames: [
          {
            hint: 'add([1, 1]): a coin on the dot 1 across, 1 up.',
            values: coins([1, 1, 1]),
            marks: [dot(1, 1, 'orange')],
            board: [
              { label: 'call', value: 'add([1, 1])', tone: 'orange' },
              { label: 'coins', value: '1' },
            ],
          },
          {
            hint: 'add([3, 1]): a coin 3 across, 1 up.',
            values: coins([1, 1, 1], [3, 1, 1]),
            marks: [dot(3, 1, 'orange')],
            board: [
              { label: 'call', value: 'add([3, 1])', tone: 'orange' },
              { label: 'coins', value: '2' },
            ],
          },
          {
            hint: 'add([1, 3]): a coin 1 across, 3 up.',
            values: coins([1, 1, 1], [3, 1, 1], [1, 3, 1]),
            marks: [dot(1, 3, 'orange')],
            board: [
              { label: 'call', value: 'add([1, 3])', tone: 'orange' },
              { label: 'coins', value: '3' },
            ],
          },
          {
            hint: 'add([4, 4]): a lonely coin in the top-right corner. Will it ever help? Watch.',
            values: fourCoins,
            marks: [dot(4, 4, 'orange')],
            board: [
              { label: 'call', value: 'add([4, 4])', tone: 'orange' },
              { label: 'coins', value: '4' },
            ],
          },
          {
            hint: 'count([3, 3]): try coin (1, 1) as the far corner. 2 across, 2 down: equal!',
            marks: [dot(3, 3, 'purple'), dot(1, 1, 'pink')],
            arrows: [{ from: at(3, 3), to: at(1, 1), tone: 'pink', label: 'far?' }],
            board: [
              { label: 'call', value: 'count([3, 3])', tone: 'purple' },
              { label: 'total', value: '0' },
            ],
          },
          {
            hint: 'Far corner (1, 1), side corners (1, 3) and (3, 1): 1 coin each. 1 × 1 × 1 = 1 square.',
            marks: squareMarks('green'),
            path: { cells: square, tone: 'green' },
            board: [
              { label: 'call', value: 'count([3, 3])', tone: 'purple' },
              { label: 'this coin', value: '1 × 1 × 1 = 1', tone: 'green' },
              { label: 'total', value: '1' },
            ],
          },
          {
            hint: '(3, 1) is 0 across and (1, 3) is 0 up from (3, 3). Neither can be the far corner.',
            marks: [dot(3, 3, 'purple'), dot(3, 1, 'red'), dot(1, 3, 'red')],
            board: [
              { label: 'call', value: 'count([3, 3])', tone: 'purple' },
              { label: 'total', value: '1' },
            ],
          },
          {
            hint: 'Coin (4, 4): 1 across, 1 up. Equal! But (4, 3) and (3, 4) are empty: 1 × 0 × 0 = 0.',
            marks: [dot(3, 3, 'purple'), dot(4, 4, 'pink'), dot(4, 3, 'red'), dot(3, 4, 'red')],
            path: { cells: [at(3, 3), at(4, 3), at(4, 4), at(3, 4), at(3, 3)], tone: 'red' },
            board: [
              { label: 'call', value: 'count([3, 3])', tone: 'purple' },
              { label: 'this coin', value: '1 × 0 × 0 = 0', tone: 'red' },
              { label: 'total', value: '1' },
            ],
          },
          {
            hint: 'Every coin checked. count([3, 3]) gives 1.',
            marks: squareMarks('green'),
            path: { cells: square, tone: 'green' },
            board: [
              { label: 'call', value: 'count([3, 3])', tone: 'purple' },
              { label: 'gives', value: '1', tone: 'green' },
            ],
            say: { text: 'one square: (3, 3) (1, 3) (1, 1) (3, 1)', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'stacks',
      label: 'Stacks multiply',
      title: 'Two coins on one dot',
      tone: 'purple',
      body: [
        'Now imagine a second coin stacked on (3, 1). The square with (3, 3) still needs one coin on each of its other 3 corners, but at (3, 1) you can pick **either** coin.',
        'Each choice is a different square: 1 × 1 × 2 = 2. That is why count **multiplies** the stacks.',
      ],
      note: 'Stacks of 2, 3 and 4 on the three corners would give 2 × 3 × 4 = 24 different squares.',
      scene: {
        kind: 'cards',
        headline: 'Pick one coin from each corner',
        cards: [
          {
            title: 'Far (1, 1)',
            lines: ['the far corner', '1 coin to pick'],
            value: '1',
            tone: 'pink',
          },
          {
            title: 'Side (1, 3)',
            lines: ['a side corner', '1 coin to pick'],
            value: '1',
            tone: 'green',
          },
          {
            title: 'Side (3, 1)',
            lines: ['a side corner', '2 coins: A or B'],
            value: '2',
            tone: 'green',
          },
        ],
        footer: '1 × 1 × 2 = 2 different squares',
      },
    },
    {
      id: 'walk-two',
      label: 'A stack and a trick',
      title: 'A stack, then a tricky question',
      tone: 'pink',
      body: [
        'First a second coin lands on (3, 1). Then the friend asks about (3, 3) again, and then about (1, 1).',
        'Watch the last question closely: the square it wants has a corner with no coin at all.',
      ],
      note: 'Asking about a dot never puts a coin there. Only add does.',
      scene: {
        ...dotGrid,
        headline: 'A number = coins on that dot',
        cells: fourCoins,
        frames: [
          {
            hint: 'add([3, 1]) again: a second coin stacks on (3, 1). That dot now says 2.',
            values: coins([1, 1, 1], [3, 1, 2], [1, 3, 1], [4, 4, 1]),
            marks: [dot(3, 1, 'orange')],
            board: [
              { label: 'call', value: 'add([3, 1])', tone: 'orange' },
              { label: 'stack', value: '2 coins', tone: 'orange' },
            ],
          },
          {
            hint: 'count([3, 3]): far corner (1, 1) again. Now 1 × 1 × 2 = 2. Coin (4, 4) still adds 0.',
            marks: squareMarks('green'),
            path: { cells: square, tone: 'green' },
            board: [
              { label: 'call', value: 'count([3, 3])', tone: 'purple' },
              { label: 'far (1, 1)', value: '1 × 1 × 2 = 2', tone: 'green' },
              { label: 'gives', value: '2', tone: 'green' },
            ],
          },
          {
            hint: 'count([1, 1]): the coins on (1, 1), (3, 1) and (1, 3) share its row or column. Skip.',
            marks: [dot(1, 1, 'purple'), dot(3, 1, 'red'), dot(1, 3, 'red')],
            board: [
              { label: 'call', value: 'count([1, 1])', tone: 'purple' },
              { label: 'total', value: '0' },
            ],
          },
          {
            hint: 'Coin (4, 4): 3 across, 3 up. Equal! But (4, 1) and (1, 4) are empty: 1 × 0 × 0 = 0.',
            marks: [dot(1, 1, 'purple'), dot(4, 4, 'pink'), dot(4, 1, 'red'), dot(1, 4, 'red')],
            path: { cells: [at(1, 1), at(4, 1), at(4, 4), at(1, 4), at(1, 1)], tone: 'red' },
            board: [
              { label: 'call', value: 'count([1, 1])', tone: 'purple' },
              { label: 'this coin', value: '1 × 0 × 0 = 0', tone: 'red' },
              { label: 'total', value: '0' },
            ],
          },
          {
            hint: 'The square (1, 1) (3, 1) (3, 3) (1, 3) needs a coin on (3, 3). There is none: 0.',
            marks: [dot(1, 1, 'purple'), dot(3, 1, 'green'), dot(1, 3, 'green'), dot(3, 3, 'red')],
            path: { cells: [at(1, 1), at(3, 1), at(3, 3), at(1, 3), at(1, 1)], tone: 'red' },
            board: [
              { label: 'call', value: 'count([1, 1])', tone: 'purple' },
              { label: 'gives', value: '0', tone: 'red' },
            ],
            say: { text: 'asking about (3, 3) earlier never put a coin there', tone: 'red' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answers',
      title: 'What count said',
      tone: 'teal',
      body: [
        'Three questions, three answers: 1, then 2 after the stack, then 0.',
        'The 0 is the sneaky one. The friend had asked about (3, 3) before, but asking never placed a coin there.',
      ],
      note: 'Answers: 1, 2, 0.',
      scene: {
        kind: 'array',
        headline: 'Each count and its answer',
        showIndex: false,
        rows: [
          { label: 'count', values: ['3,3', '3,3', '1,1'] },
          { label: 'gives', values: [1, 2, 0] },
        ],
        frames: [
          {
            hint: 'Same question twice, different answers: the stack on (3, 1) doubled it.',
            marks: [
              { row: 1, from: 0, to: 1, tone: 'green', style: 'fill' },
              { row: 1, from: 2, tone: 'red', style: 'ring' },
            ],
            hops: [{ row: 1, from: 0, to: 1, tone: 'green', label: '× 2' }],
            board: [{ label: 'answers', value: '1, 2, 0', tone: 'teal' }],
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
        'cnt is a Go map from a dot to how many coins sit on it. Count goes through every dot that has coins and tries it as the far corner.',
        'A Go map has no fixed order, so the coins may be tried in any order. The total always comes out the same. In the costs, p = how many dots hold coins.',
      ],
      note: 'Reading a dot that is not in a Go map gives 0, so an empty corner makes the product 0.',
      scene: {
        kind: 'code',
        code: 'type DetectSquares struct {\n\tcnt map[[2]int]int\n}\n\nfunc Constructor() DetectSquares { return DetectSquares{cnt: map[[2]int]int{}} }\n\nfunc (d *DetectSquares) Add(point []int) {\n\td.cnt[[2]int{point[0], point[1]}]++\n}\n\nfunc (d *DetectSquares) Count(point []int) int {\n\tqx, qy, res := point[0], point[1], 0\n\tfor p, freq := range d.cnt {\n\t\tpx, py := p[0], p[1]\n\t\tif px == qx || abs(px-qx) != abs(py-qy) {\n\t\t\tcontinue\n\t\t}\n\t\tres += freq * d.cnt[[2]int{px, qy}] * d.cnt[[2]int{qx, py}]\n\t}\n\treturn res\n}\n\nfunc abs(x int) int {\n\tif x < 0 {\n\t\treturn -x\n\t}\n\treturn x\n}\n',
        notes: [
          {
            match: 'cnt map[[2]int]int',
            note: 'dot → how many coins sit on it',
            tone: 'orange',
            role: 'setup',
            why: 'Coins can stack on one dot, so we count them instead of just marking the dot.',
          },
          {
            match: 'func Constructor()',
            note: 'an empty dot grid',
            tone: 'teal',
            role: 'setup',
            why: 'No coins yet, so the map starts empty.',
          },
          {
            match: 'd.cnt[[2]int{point[0], point[1]}]++',
            note: 'add: one more coin on that dot',
            tone: 'orange',
            role: 'update',
            why: 'The second add([3, 1]) makes that dot say 2, which doubles later answers.',
          },
          {
            match: 'qx, qy, res := point[0], point[1], 0',
            note: 'the friend’s dot; no squares yet',
            tone: 'purple',
            role: 'setup',
            why: 'The asked dot is one corner of every square we count; the tally starts at 0.',
          },
          {
            match: 'for p, freq := range d.cnt {',
            note: 'try every coin dot as the far corner',
            tone: 'pink',
            role: 'loop',
            why: 'The far corner fixes the whole square, so trying each coin dot finds every square once.',
          },
          {
            match: 'px, py := p[0], p[1]',
            note: 'where this far corner sits',
            tone: 'pink',
            role: 'setup',
            why: 'Its x and y tell us the other two corners: (px, qy) and (qx, py).',
          },
          {
            match: 'if px == qx || abs(px-qx) != abs(py-qy) {',
            note: '0 across, or across ≠ up/down? skip',
            tone: 'red',
            role: 'guard',
            why: 'A square cannot be flat and needs equal sides — (1, 3) is 2 across but 0 up from (3, 3).',
          },
          {
            match: 'continue',
            note: 'not a square corner: next dot',
            tone: 'red',
            role: 'move',
            why: 'This dot cannot be the far corner, so it adds nothing.',
          },
          {
            match: 'res += freq * d.cnt[[2]int{px, qy}]',
            note: 'far coins × side coins × side coins',
            tone: 'green',
            role: 'update',
            why: 'Each choice of one coin per corner is its own square: 1 × 1 × 2 = 2 after the stack.',
          },
          {
            match: 'return res',
            note: 'all the squares added up',
            tone: 'green',
            role: 'result',
            why: 'count([3, 3]) gives 1, then 2 after the second coin on (3, 1).',
          },
          {
            match: 'func abs(x int) int {',
            note: 'steps are steps: −2 counts as 2',
            tone: 'orange',
            role: 'recurse',
            why: 'The far corner can be left, right, up or down, so only the distance matters.',
          },
          {
            match: 'if x < 0 {',
            note: 'a step to the left or down?',
            tone: 'orange',
            role: 'compare',
            why: 'Negative steps must be flipped before comparing side lengths.',
          },
          {
            match: 'return -x',
            note: 'flip it to a positive length',
            tone: 'orange',
            role: 'result',
            why: 'From (3, 3) to (1, 1) is −2 across, which is a side of length 2.',
          },
          {
            match: 'return x',
            note: 'already a length',
            tone: 'orange',
            role: 'result',
            why: 'Positive steps are already distances.',
          },
        ],
        cost: {
          time: 'add: O(1) · count: one look per coin dot → O(p)',
          space: 'one entry per dot that has coins → O(p)',
        },
      },
    },
  ],
};

export default spec;
