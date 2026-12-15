import type { ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: nums [3, 1, 3, 2, 3] (catalog Python, dice rolls fixed by hand).
 *   pick(3): 1st 3 at spot 0 (1-face dice → 1, switch → 0), 2nd at spot 2
 *            (coin → 1, switch → 2), 3rd at spot 4 (3-face → 2, keep) → 2.
 *   pick(3): spot 0 switch → 0, spot 2 coin → 2 keep, spot 4 → 1 switch → 4.
 *   pick(2): only spot 3 → 3.
 * A j-face dice showing 1 is rand.Intn(j) == 0.
 * The fairness step plays 6 presses where every dice lands exactly as often
 * as its odds: finger counts per spot (0, 2, 4) go 6 0 0 → 3 3 0 → 2 2 2.
 */

const _ = '';
const cards = [3, 1, 3, 2, 3];

const at = (walk: number, finger: number) => [
  { at: walk, label: 'i', tone: 'blue' as const },
  { at: finger, label: 'finger', tone: 'green' as const },
];

const spec: ScribbleSpec = {
  itemId: 'prep-design-random-pick-index',
  title: 'How Random Pick Index works',
  kicker: 'A line of kids with number cards, one pointing finger, and a dice',
  steps: [
    {
      id: 'story',
      label: 'The line of kids',
      title: 'Pick a kid holding a 3',
      tone: 'teal',
      body: [
        'Five kids stand in a line, in spots 0 to 4. Each holds a number card: [[teal|3, 1, 3, 2, 3]].',
        'The teacher asks: “Give me the spot of a kid holding a 3, and be fair!” Three kids hold a 3. So each must be picked [[purple|1 time in 3]].',
      ],
      note: 'The line could be huge. We want to walk past it once and remember only one kid at a time.',
      scene: {
        kind: 'story',
        headline: 'A fair pick among the 3s',
        props: [
          { icon: 'person', label: 'Five kids', sub: 'cards 3 1 3 2 3', tone: 'teal' },
          { icon: 'dice', label: 'A fair dice', sub: 'no favourites', tone: 'purple' },
          { icon: 'flag', label: 'One spot', sub: 'of a kid with a 3', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'The same question can get a different answer each time.',
      },
    },
    {
      id: 'buttons',
      label: 'Two buttons',
      title: 'The line has two buttons',
      tone: 'blue',
      body: [
        '[[blue|Constructor(nums)]] lines up the kids with their cards. It keeps the line as it is, and nothing else.',
        '[[green|pick(target)]] answers the spot of one kid holding target, picked fairly. The target is always somewhere in the line.',
      ],
      note: 'Fair means: if 3 kids hold the target, each one gets picked 1 time in 3, over many presses.',
      scene: {
        kind: 'cards',
        headline: 'Line up once, pick many times',
        cards: [
          {
            title: 'Constructor',
            lines: ['takes the cards', 'keeps the line as it is'],
            tone: 'blue',
            icon: 'person',
          },
          {
            title: 'pick(target)',
            lines: ['walk the line once', 'answer one spot whose', 'card is the target'],
            tone: 'green',
            icon: 'dice',
          },
        ],
        footer: 'pick can be pressed again and again.',
      },
    },
    {
      id: 'easy-ideas',
      label: 'Easy ways fail',
      title: 'Two easy ideas, two problems',
      tone: 'pink',
      body: [
        'Always answer the first 3 you see? Quick, but the kid in spot 0 wins every single time. [[red|Not fair.]]',
        'Write down every spot holding a 3, then roll a dice to choose one? Fair, but that list can grow [[orange|as long as the whole line]], and every new target needs a new list.',
      ],
      note: 'We want both: fair like the list, small like a single finger.',
      scene: {
        kind: 'cards',
        headline: 'Fair, fast, and no big list?',
        cards: [
          {
            title: 'First one',
            lines: ['stop at the', 'first 3 you see', 'spot 0 every time'],
            value: 'unfair',
            tone: 'red',
            icon: 'flag',
          },
          {
            title: 'List them all',
            lines: ['write each spot', 'that holds a 3,', 'roll for one'],
            value: 'big list',
            tone: 'orange',
            icon: 'scroll',
          },
          {
            title: 'Point + roll',
            lines: ['one walk', 'point at one kid', 'roll at each 3'],
            value: 'fair',
            tone: 'green',
            icon: 'dice',
            wins: true,
          },
        ],
        footer: 'The winner remembers one spot and still stays fair.',
      },
    },
    {
      id: 'finger-trick',
      label: 'The finger trick',
      title: 'At the j-th 3, roll a j-face dice',
      tone: 'purple',
      body: [
        'Walk the line with your [[green|finger]] pointing at one kid. Each time you meet a kid with a 3, count it: 1st, 2nd, 3rd…',
        'At the j-th one, roll a dice with j faces. If it shows [[purple|1]], move your finger to this kid. Anything else: keep pointing where you were.',
      ],
      note: 'A 1-face dice always shows 1, so the first 3 always grabs the finger. A 2-face dice is a coin flip.',
      scene: {
        kind: 'cards',
        headline: 'Switch only when the dice shows 1',
        cards: [
          {
            title: '1st 3',
            lines: ['dice: 1 face', 'always shows 1', '→ switch'],
            value: '1 in 1',
            tone: 'green',
            icon: 'dice',
          },
          {
            title: '2nd 3',
            lines: ['dice: 2 faces', '1 → switch', '2 → keep'],
            value: '1 in 2',
            tone: 'blue',
            icon: 'dice',
          },
          {
            title: '3rd 3',
            lines: ['dice: 3 faces', '1 → switch', '2 or 3 → keep'],
            value: '1 in 3',
            tone: 'purple',
            icon: 'dice',
          },
        ],
        footer: 'Later kids switch less often. That is what keeps it fair.',
      },
    },
    {
      id: 'walk',
      label: 'Walk the line',
      title: 'One press of pick(3)',
      tone: 'green',
      body: [
        'One press of pick(3), drawn kid by kid. The [[blue|i]] arrow walks the line; the [[green|finger]] arrow shows who you point at.',
        'Paper can’t roll a real dice, so we pick each roll ourselves and say it in the hint.',
      ],
      note: 'Kids holding a 1 or a 2 are skipped: no dice, no change.',
      scene: {
        kind: 'array',
        headline: 'Cards: 3, 1, 3, 2, 3',
        rows: [{ label: 'cards', values: cards }],
        frames: [
          {
            hint: 'Spot 0 holds a 3: the 1st one. A 1-face dice can only show 1 → point at spot 0.',
            pointers: at(0, 0),
            marks: [{ from: 0, tone: 'green', style: 'fill' }],
            board: [
              { label: 'call', value: 'pick(3)', tone: 'green' },
              { label: '3s seen', value: '1' },
              { label: 'dice', value: '1 face → 1', tone: 'purple' },
            ],
          },
          {
            hint: 'Spot 1 holds a 1. Not a 3, so walk on. The finger stays on spot 0.',
            pointers: at(1, 0),
            marks: [
              { from: 0, tone: 'green', style: 'fill' },
              { from: 1, tone: 'faint', style: 'cross' },
            ],
            board: [
              { label: 'call', value: 'pick(3)', tone: 'green' },
              { label: '3s seen', value: '1' },
            ],
          },
          {
            hint: 'Spot 2: the 2nd 3. Roll the 2-face dice. We pick the roll 1 → move the finger here.',
            pointers: at(2, 2),
            marks: [{ from: 2, tone: 'green', style: 'fill' }],
            hops: [{ from: 0, to: 2, tone: 'green', label: 'switch' }],
            board: [
              { label: 'call', value: 'pick(3)', tone: 'green' },
              { label: '3s seen', value: '2' },
              { label: 'dice', value: '2 faces → 1', tone: 'purple' },
            ],
          },
          {
            hint: 'Spot 3 holds a 2: walk on. The finger stays on spot 2.',
            pointers: at(3, 2),
            marks: [
              { from: 2, tone: 'green', style: 'fill' },
              { from: 3, tone: 'faint', style: 'cross' },
            ],
            board: [
              { label: 'call', value: 'pick(3)', tone: 'green' },
              { label: '3s seen', value: '2' },
            ],
          },
          {
            hint: 'Spot 4: the 3rd 3. Roll the 3-face dice. We pick the roll 2: not 1, so the finger stays.',
            pointers: at(4, 2),
            marks: [
              { from: 2, tone: 'green', style: 'fill' },
              { from: 4, tone: 'purple', style: 'ring' },
            ],
            board: [
              { label: 'call', value: 'pick(3)', tone: 'green' },
              { label: '3s seen', value: '3' },
              { label: 'dice', value: '3 faces → 2', tone: 'purple' },
            ],
          },
          {
            hint: 'End of the line. The finger points at spot 2, so pick(3) gives 2.',
            pointers: [{ at: 2, label: 'finger', tone: 'green' }],
            marks: [{ from: 2, tone: 'green', style: 'ring' }],
            board: [
              { label: 'call', value: 'pick(3)', tone: 'green' },
              { label: 'gives', value: '2', tone: 'green' },
            ],
            say: { text: 'one walk, one finger, a fair answer', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'walk-again',
      label: 'Press it again',
      title: 'Same button, new rolls',
      tone: 'orange',
      body: [
        'Press pick(3) again. The dice rolls come out different, so the answer can be different too. This time we only stop at the 3s.',
        'Then pick(2): only one kid holds a 2, so the 1-face dice makes that kid the answer every time.',
      ],
      note: 'Three presses gave 2, then 4, then 3. Random answers, but never a wrong one.',
      scene: {
        kind: 'array',
        headline: 'Cards: 3, 1, 3, 2, 3',
        rows: [{ label: 'cards', values: cards }],
        frames: [
          {
            hint: 'pick(3) again. Spot 0, the 1st 3: the 1-face dice can only show 1 → point at spot 0.',
            pointers: at(0, 0),
            marks: [{ from: 0, tone: 'green', style: 'fill' }],
            board: [
              { label: 'call', value: 'pick(3)', tone: 'green' },
              { label: '3s seen', value: '1' },
              { label: 'dice', value: '1 face → 1', tone: 'purple' },
            ],
          },
          {
            hint: 'Spot 2, the 2nd 3: this time we pick the roll 2 → keep pointing at spot 0.',
            pointers: at(2, 0),
            marks: [
              { from: 0, tone: 'green', style: 'fill' },
              { from: 2, tone: 'purple', style: 'ring' },
            ],
            board: [
              { label: 'call', value: 'pick(3)', tone: 'green' },
              { label: '3s seen', value: '2' },
              { label: 'dice', value: '2 faces → 2', tone: 'purple' },
            ],
          },
          {
            hint: 'Spot 4, the 3rd 3: we pick the roll 1 → switch to spot 4. pick(3) gives 4.',
            pointers: at(4, 4),
            marks: [{ from: 4, tone: 'green', style: 'fill' }],
            hops: [{ from: 0, to: 4, tone: 'green', label: 'switch' }],
            board: [
              { label: 'call', value: 'pick(3)', tone: 'green' },
              { label: 'dice', value: '3 faces → 1', tone: 'purple' },
              { label: 'gives', value: '4', tone: 'green' },
            ],
          },
          {
            hint: 'pick(2): only spot 3 holds a 2. Its 1-face dice shows 1, so the answer is 3.',
            pointers: [{ at: 3, label: 'finger', tone: 'green' }],
            marks: [
              { from: 3, tone: 'green', style: 'fill' },
              { from: 0, to: 2, tone: 'faint', style: 'cross' },
              { from: 4, tone: 'faint', style: 'cross' },
            ],
            board: [
              { label: 'call', value: 'pick(2)', tone: 'green' },
              { label: 'gives', value: '3', tone: 'green' },
            ],
          },
        ],
      },
    },
    {
      id: 'fair',
      label: 'Why it is fair',
      title: 'Each 3 wins 1 time in 3',
      tone: 'pink',
      body: [
        'Picture 6 presses of pick(3) where every dice lands exactly as often as it should. A coin shows 1 in half of them, a 3-face dice in a third. Where does the [[green|finger]] end up?',
        'The same with fractions: spot 0 must survive the coin (1/2) and the last dice (2/3): 1/2 × 2/3 = 1/3. Spot 2 must win its coin (1/2), then survive (2/3): 1/3. Spot 4 needs a 1: 1/3.',
      ],
      note: 'This trick is called **reservoir sampling**: keep one, and let the j-th newcomer take over 1 time in j.',
      scene: {
        kind: 'array',
        headline: '6 perfectly fair presses of pick(3)',
        showIndex: false,
        rows: [
          { label: 'spot', values: [0, 2, 4] },
          { label: 'finger on', values: [_, _, _] },
        ],
        frames: [
          {
            hint: 'Spot 0, the 1st 3: its 1-face dice always shows 1. In all 6 presses, the finger is on it.',
            values: [
              [0, 2, 4],
              [6, 0, 0],
            ],
            marks: [{ row: 1, from: 0, tone: 'green', style: 'fill' }],
            board: [
              { label: 'presses', value: '6' },
              { label: 'switches', value: 'always', tone: 'purple' },
            ],
          },
          {
            hint: 'Spot 2, the 2nd 3: the coin shows 1 in half the presses, so in 3 of them the finger moves.',
            values: [
              [0, 2, 4],
              [3, 3, 0],
            ],
            hops: [{ row: 1, from: 0, to: 1, tone: 'green', label: '3 move' }],
            board: [
              { label: 'presses', value: '6' },
              { label: 'switches', value: '1 in 2', tone: 'purple' },
            ],
          },
          {
            hint: 'Spot 4, the 3rd 3: its dice shows 1 in a third. From each spot, 1 press in 3 moves here.',
            values: [
              [0, 2, 4],
              [2, 2, 2],
            ],
            hops: [
              { row: 1, from: 0, to: 2, tone: 'green', label: '1 each' },
              { row: 1, from: 1, to: 2, tone: 'green' },
            ],
            board: [
              { label: 'presses', value: '6' },
              { label: 'switches', value: '1 in 3', tone: 'purple' },
            ],
          },
          {
            hint: '2, 2, 2: every kid holding a 3 is picked in 2 of the 6 presses. That is 1 time in 3.',
            marks: [{ row: 1, from: 0, to: 2, tone: 'green', style: 'done' }],
            board: [{ label: 'each 3', value: '2 in 6 = 1 in 3', tone: 'green' }],
            say: { text: 'later kids switch less often, and it evens out exactly', tone: 'green' },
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
        'res is the finger and cnt counts the kids holding the target so far. Each coloured line is something you already drew.',
      ],
      note: 'rand.Intn(cnt) rolls 0 to cnt − 1, so 0 plays the part of “the dice shows 1”.',
      scene: {
        kind: 'code',
        code: 'import "math/rand"\n\ntype Solution struct{ nums []int }\n\nfunc Constructor(nums []int) Solution { return Solution{nums} }\n\nfunc (s *Solution) Pick(target int) int {\n\tres, cnt := -1, 0\n\tfor i, v := range s.nums {\n\t\tif v == target {\n\t\t\tcnt++\n\t\t\tif rand.Intn(cnt) == 0 {\n\t\t\t\tres = i\n\t\t\t}\n\t\t}\n\t}\n\treturn res\n}\n',
        notes: [
          {
            match: 'type Solution struct{ nums []int }',
            note: 'the line of kids, kept as it is',
            tone: 'teal',
            role: 'setup',
            why: 'No map of spots is built — the walk itself finds the matches, using almost no memory.',
          },
          {
            match: 'func Constructor(nums []int)',
            note: 'just remember the line',
            tone: 'teal',
            role: 'setup',
            why: 'All the work happens when pick is pressed.',
          },
          {
            match: 'res, cnt := -1, 0',
            note: 'no finger yet, no matches seen',
            tone: 'green',
            role: 'setup',
            why: 'cnt counts the 3s met so far; it sets how many faces the next dice has.',
          },
          {
            match: 'for i, v := range s.nums {',
            note: 'walk the line once',
            tone: 'blue',
            role: 'loop',
            why: 'We never need to know how many 3s there are before we start.',
          },
          {
            match: 'if v == target {',
            note: 'does this kid hold the target?',
            tone: 'blue',
            role: 'compare',
            why: 'Kids holding 1 or 2 are walked past; the finger stays put.',
          },
          {
            match: 'cnt++',
            note: 'this is the j-th match',
            tone: 'purple',
            role: 'update',
            why: 'Spot 4 is the 3rd 3, so it rolls a 3-face dice.',
          },
          {
            match: 'if rand.Intn(cnt) == 0 {',
            note: 'roll a cnt-face dice: did it show 1?',
            tone: 'purple',
            role: 'compare',
            why: 'The j-th match wins the finger 1 time in j, which leaves every 3 picked 1 time in 3.',
          },
          {
            match: 'res = i',
            note: 'move the finger to this kid',
            tone: 'green',
            role: 'update',
            why: 'On the first press, the coin at spot 2 shows 1, so the finger moves to 2.',
          },
          {
            match: 'return res',
            note: 'the kid the finger points at',
            tone: 'green',
            role: 'result',
            why: 'The first pick(3) gives 2, the second gives 4.',
          },
        ],
        cost: {
          time: 'one walk down the line per pick → O(n)',
          space: 'one finger and one counter → O(1) extra',
        },
      },
    },
  ],
};

export default spec;
