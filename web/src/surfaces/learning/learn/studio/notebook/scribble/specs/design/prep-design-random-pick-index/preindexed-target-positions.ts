import type { GridScene, ScribbleSpec, SpecCell } from '../../../spec/scribbleSpec';

/*
 * Example (same as the reference): nums [3, 1, 3, 2, 3].
 * From the preindexed Go, instrumented (rand.Intn swapped for fixed rolls, chosen by hand
 * so the answers match the reference walk: 2, then 4, then 3):
 *   Constructor: spot 0 card 3 → 3s [0] · spot 1 card 1 → 1s [1] · spot 2 card 3 → 3s [0 2] ·
 *                spot 3 card 2 → 2s [3] · spot 4 card 3 → 3s [0 2 4].
 *   pick(3): list [0 2 4], Intn(3) → 1 → spot 2.
 *   pick(3): Intn(3) → 2 → spot 4.
 *   pick(2): list [3], Intn(1) → 0 → spot 3.
 * Grid rows are the lists (in first-seen order; a Go map has no order), columns are slots.
 */

const _ = '';
const cards = [3, 1, 3, 2, 3];

const lists = (three: SpecCell[], one: SpecCell[], two: SpecCell[]): SpecCell[][] => [
  three,
  one,
  two,
];

const FULL = lists([0, 2, 4], [1, _, _], [3, _, _]);

const notebook = (cells: SpecCell[][]): Omit<GridScene, 'frames' | 'headline'> => ({
  kind: 'grid',
  rowLabels: ['of 3', 'of 1', 'of 2'],
  colLabels: ['0', '1', '2'],
  cells,
});

const spec: ScribbleSpec = {
  itemId: 'prep-design-random-pick-index',
  solution: {
    approachId: 'preindexed-target-positions',
    label: 'Preindexed target positions',
    file: 'variants/preindexed-target-positions.go',
  },
  title: 'Random Pick Index by lists of spots',
  kicker: 'Write down where every card stands once, then each pick is a single roll',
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
      note: 'The teacher will ask again and again. This time we walk the line once and write things down.',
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
        footer: 'This time: write the spots down once, then just roll.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Walk every time, or write it down?',
      tone: 'pink',
      body: [
        'The main way walks the whole line on **every** pick, pointing a finger and rolling a dice at each 3 it meets. It needs no lists at all.',
        'This way walks the line just [[green|once]], at the start, and writes a list of spots for every card number. Then each pick is one look at the list and one roll.',
        'The price: the lists hold every spot in the line. Worth it when pick is pressed many times.',
      ],
      note: 'This is the “list them all” idea the main way turned down because of the big list. Here we pay for the list on purpose.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to pick fairly',
        cards: [
          {
            title: 'Point + roll',
            lines: ['walk the line every pick', 'roll at each 3 you meet', 'the main way'],
            value: 'no lists',
            tone: 'blue',
            icon: 'person',
          },
          {
            title: 'Lists first',
            lines: ['walk the line once', 'list where each card is', 'a pick = one roll'],
            value: 'quick picks',
            tone: 'green',
            icon: 'scroll',
            wins: true,
          },
        ],
        footer: 'Here we follow the lists.',
      },
    },
    {
      id: 'key-idea',
      label: 'Write it down',
      title: 'Where do the 3s stand?',
      tone: 'orange',
      body: [
        'Walk the line once and write down the spot of every kid holding a 3: spots [[green|0, 2 and 4]]. That short list is all a pick(3) needs.',
        'The small numbers under the list are its **slots**: slot 0, slot 1, slot 2. A pick rolls one slot.',
      ],
      note: 'The kids with a 1 and a 2 get lists too, so any card can be picked.',
      scene: {
        kind: 'array',
        headline: 'Cards: 3, 1, 3, 2, 3',
        rows: [
          { label: 'cards', values: cards },
          { label: '3s at', values: [0, 2, 4] },
        ],
        frames: [
          {
            hint: 'The kids at spots 0, 2 and 4 hold a 3. Their spots go on the 3s list, in order.',
            marks: [
              { row: 0, from: 0, tone: 'green', style: 'fill' },
              { row: 0, from: 2, tone: 'green', style: 'fill' },
              { row: 0, from: 4, tone: 'green', style: 'fill' },
            ],
            links: [
              { from: [0, 0], to: [1, 0], tone: 'green' },
              { from: [0, 2], to: [1, 1], tone: 'green' },
              { from: [0, 4], to: [1, 2], tone: 'green' },
            ],
            board: [{ label: '3s list', value: '0, 2, 4', tone: 'green' }],
          },
          {
            hint: 'A pick(3) never walks the line again: it rolls one of the 3 slots of this list.',
            marks: [{ row: 1, from: 0, to: 2, tone: 'purple', style: 'ring' }],
            board: [
              { label: 'pick(3)', value: 'roll a slot: 0–2', tone: 'purple' },
              { label: 'line walks', value: 'none', tone: 'green' },
            ],
            say: { text: 'the work moves to the start', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'build',
      label: 'Build the lists',
      title: 'One walk fills the notebook',
      tone: 'green',
      body: [
        'Constructor(nums) walks the line once. Each kid’s spot is written at the end of the list for their card. Each row of the notebook is one list; the numbers on top are slots.',
        'A list is made the first time its card shows up.',
      ],
      note: 'The lists come out in spot order, because the walk goes from spot 0 to spot 4.',
      scene: {
        ...notebook(lists([_, _, _], [_, _, _], [_, _, _])),
        headline: 'The notebook: card → spots',
        frames: [
          {
            hint: 'Constructor(nums) gets the cards 3, 1, 3, 2, 3. The notebook starts empty.',
            board: [
              { label: 'call', value: 'Constructor(nums)', tone: 'blue' },
              { label: 'cards', value: '3 1 3 2 3', tone: 'teal' },
            ],
          },
          {
            hint: 'Spot 0 holds a 3: the 3s list gets 0.',
            values: lists([0, _, _], [_, _, _], [_, _, _]),
            marks: [{ r: 0, c: 0, tone: 'green', style: 'fill' }],
            board: [
              { label: 'call', value: 'Constructor(nums)', tone: 'blue' },
              { label: 'spot 0', value: 'card 3' },
            ],
          },
          {
            hint: 'Spot 1 holds a 1: a new list for the 1s gets 1.',
            values: lists([0, _, _], [1, _, _], [_, _, _]),
            marks: [{ r: 1, c: 0, tone: 'green', style: 'fill' }],
            board: [
              { label: 'call', value: 'Constructor(nums)', tone: 'blue' },
              { label: 'spot 1', value: 'card 1' },
            ],
          },
          {
            hint: 'Spot 2 holds a 3: the 3s list gets 2, after the 0.',
            values: lists([0, 2, _], [1, _, _], [_, _, _]),
            marks: [{ r: 0, c: 1, tone: 'green', style: 'fill' }],
            board: [
              { label: 'call', value: 'Constructor(nums)', tone: 'blue' },
              { label: 'spot 2', value: 'card 3' },
            ],
          },
          {
            hint: 'Spot 3 holds a 2: a new list for the 2s gets 3.',
            values: lists([0, 2, _], [1, _, _], [3, _, _]),
            marks: [{ r: 2, c: 0, tone: 'green', style: 'fill' }],
            board: [
              { label: 'call', value: 'Constructor(nums)', tone: 'blue' },
              { label: 'spot 3', value: 'card 2' },
            ],
          },
          {
            hint: 'Spot 4 holds a 3: the 3s list gets 4. End of the line: three lists, five spots.',
            values: FULL,
            marks: [{ r: 0, c: 2, tone: 'green', style: 'fill' }],
            board: [
              { label: 'call', value: 'Constructor(nums)', tone: 'blue' },
              { label: 'spot 4', value: 'card 3' },
            ],
            say: { text: 'one walk, and the line is never walked again', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'pick',
      label: 'Press pick',
      title: 'One look, one roll',
      tone: 'purple',
      body: [
        'pick(target) finds the target’s list, then rolls a dice with one face per slot. The face it shows is the slot, and the slot holds the answer.',
        'Paper can’t roll a real dice, so we pick each roll ourselves and say it in the hint.',
      ],
      note: 'Three presses gave 2, then 4, then 3. Random answers, but never a wrong one.',
      scene: {
        ...notebook(FULL),
        headline: 'The notebook: card → spots',
        frames: [
          {
            hint: 'pick(3): the 3s list is 0, 2, 4. Roll faces 0 to 2: we pick 1. Slot 1 holds spot 2.',
            marks: [
              { r: 0, c: 0, c2: 2, tone: 'purple', style: 'ring' },
              { r: 0, c: 1, tone: 'green', style: 'fill' },
            ],
            board: [
              { label: 'call', value: 'pick(3)', tone: 'purple' },
              { label: 'gives', value: '2', tone: 'green' },
              { label: 'roll', value: '3 faces → 1', tone: 'purple' },
            ],
          },
          {
            hint: 'pick(3) again: same list, new roll. We pick 2 this time. Slot 2 holds spot 4.',
            marks: [
              { r: 0, c: 0, c2: 2, tone: 'purple', style: 'ring' },
              { r: 0, c: 2, tone: 'green', style: 'fill' },
            ],
            board: [
              { label: 'call', value: 'pick(3)', tone: 'purple' },
              { label: 'gives', value: '4', tone: 'green' },
              { label: 'roll', value: '3 faces → 2', tone: 'purple' },
            ],
          },
          {
            hint: 'pick(2): the 2s list holds only spot 3. A 1-face dice can only show 0: spot 3.',
            marks: [
              { r: 2, c: 0, tone: 'purple', style: 'ring' },
              { r: 2, c: 0, tone: 'green', style: 'fill' },
            ],
            board: [
              { label: 'call', value: 'pick(2)', tone: 'purple' },
              { label: 'gives', value: '3', tone: 'green' },
              { label: 'roll', value: '1 face → 0', tone: 'purple' },
            ],
            say: { text: 'no walking: one look, one roll', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'Check the kids',
      title: 'Every answer holds the target',
      tone: 'pink',
      body: [
        'Back to the line. pick(3) answered spot 2, then spot 4: both kids really hold a 3. pick(2) answered spot 3, the only kid with a 2.',
      ],
      note: 'Answers: 2, 4, 3 with these rolls. Other rolls give other spots, always holding the target.',
      scene: {
        kind: 'array',
        headline: 'Cards: 3, 1, 3, 2, 3',
        rows: [{ label: 'cards', values: cards }],
        frames: [
          {
            hint: 'Spots 2 and 4 hold a 3 (the two pick(3) answers). Spot 3 holds the 2.',
            marks: [
              { from: 2, tone: 'green', style: 'ring' },
              { from: 4, tone: 'green', style: 'ring' },
              { from: 3, tone: 'orange', style: 'ring' },
            ],
            pointers: [
              { at: 2, label: 'pick 1', tone: 'green' },
              { at: 4, label: 'pick 2', tone: 'green' },
              { at: 3, label: 'pick 3', tone: 'orange' },
            ],
            board: [
              { label: 'pick(3)', value: '2, then 4', tone: 'green' },
              { label: 'pick(2)', value: '3', tone: 'orange' },
            ],
          },
        ],
      },
    },
    {
      id: 'fair',
      label: 'Why it is fair',
      title: 'One face per kid',
      tone: 'teal',
      body: [
        'The dice has exactly as many faces as the list has spots, and every face is equally likely. So each kid holding a 3 is picked [[purple|1 time in 3]].',
        'No finger, no switching: the fairness comes straight from the dice.',
      ],
      note: 'In Go, rand.Intn(3) gives 0, 1 or 2, each a third of the time.',
      scene: {
        kind: 'cards',
        headline: 'pick(3): the 3s list is 0, 2, 4',
        cards: [
          {
            title: 'Face 0',
            lines: ['slot 0', 'spot 0'],
            value: '1 in 3',
            tone: 'green',
            icon: 'dice',
          },
          {
            title: 'Face 1',
            lines: ['slot 1', 'spot 2'],
            value: '1 in 3',
            tone: 'blue',
            icon: 'dice',
          },
          {
            title: 'Face 2',
            lines: ['slot 2', 'spot 4'],
            value: '1 in 3',
            tone: 'purple',
            icon: 'dice',
          },
        ],
        footer: 'Every kid with a 3 gets exactly one face.',
      },
    },
    {
      id: 'cost',
      label: 'Many picks',
      title: 'Pay once, then pick quickly',
      tone: 'orange',
      body: [
        'Building the lists walks the line once: 1,000 steps for 1,000 kids. After that, each pick is one look and one roll.',
        'The main way walks all 1,000 kids on every pick: 10,000 picks would be 10 million steps.',
      ],
      note: 'The price: the lists hold all 1,000 spots, while the main way keeps only a finger and a counter.',
      scene: {
        kind: 'growth',
        headline: 'A line of 1,000 kids: steps with lists',
        rows: [
          { left: '1 pick', right: '1,000 + 1 steps' },
          { left: '100 picks', right: '1,000 + 100 steps' },
          { left: '10,000 picks', right: '1,000 + 10,000' },
        ],
        mood: 'happy',
        footer: 'Point + roll: 1,000 steps for every single pick.',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'positions is the notebook: a Go map from a card number to its list of spots. Constructor fills it in one walk; Pick reads one list and rolls.',
      ],
      note: 'rand.Intn(n) rolls a whole number from 0 to n − 1: exactly the slot numbers.',
      scene: {
        kind: 'code',
        code: 'import "math/rand"\n\ntype Solution struct {\n\tpositions map[int][]int\n}\n\nfunc Constructor(nums []int) Solution {\n\tpositions := map[int][]int{}\n\tfor index, value := range nums {\n\t\tpositions[value] = append(positions[value], index)\n\t}\n\treturn Solution{positions: positions}\n}\n\nfunc (s *Solution) Pick(target int) int {\n\tchoices := s.positions[target]\n\tif len(choices) == 0 {\n\t\treturn -1\n\t}\n\treturn choices[rand.Intn(len(choices))]\n}\n',
        notes: [
          {
            match: 'import "math/rand"',
            note: "Go's dice",
            tone: 'purple',
            role: 'setup',
            why: 'rand.Intn rolls a fair dice with any number of faces, which is all the fairness this way needs.',
          },
          {
            match: 'positions map[int][]int',
            note: 'the notebook: card → list of spots',
            tone: 'teal',
            role: 'setup',
            why: 'Paying memory for every spot up front turns each pick into one look and one roll.',
          },
          {
            match: 'positions := map[int][]int{}',
            note: 'a fresh, empty notebook',
            tone: 'teal',
            role: 'setup',
            why: "A card's list is made the first time that card shows up.",
          },
          {
            match: 'for index, value := range nums {',
            note: 'walk the line once',
            tone: 'blue',
            role: 'loop',
            why: "One walk at the start replaces the main way's walk on every pick.",
          },
          {
            match: 'positions[value] = append(positions[value], index)',
            note: "write this spot on its card's list",
            tone: 'green',
            role: 'push',
            why: "After the walk, card 3's list reads 0, 2, 4 — every kid holding a 3.",
          },
          {
            match: 'return Solution{positions: positions}',
            note: 'keep the lists, not the line',
            tone: 'teal',
            role: 'result',
            why: 'Picks only ever need the lists, so the line itself is not kept.',
          },
          {
            match: 'choices := s.positions[target]',
            note: "the target's list: one look",
            tone: 'purple',
            role: 'lookup',
            why: 'No walking: the list of spots for the target is ready in the notebook.',
          },
          {
            match: 'if len(choices) == 0 {',
            note: 'card not in the line? (never, here)',
            tone: 'red',
            role: 'guard',
            why: 'rand.Intn(0) would crash, so an empty list is caught first even though the rules promise a match.',
          },
          {
            match: 'return -1',
            note: 'answer -1 for a missing card',
            tone: 'red',
            role: 'result',
            why: '−1 is a safe "nobody" answer if a card is ever missing.',
          },
          {
            match: 'return choices[rand.Intn(len(choices))]',
            note: 'roll a slot, give back its spot',
            tone: 'purple',
            role: 'result',
            why: 'One dice face per kid with the card makes every kid equally likely: 1 time in 3 for the 3s.',
          },
        ],
        cost: {
          time: 'one walk to build → O(n), then one roll per pick → O(1)',
          space: 'every spot is written down once → O(n)',
        },
      },
    },
  ],
};

export default spec;
