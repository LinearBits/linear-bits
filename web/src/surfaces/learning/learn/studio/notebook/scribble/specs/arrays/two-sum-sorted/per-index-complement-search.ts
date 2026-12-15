import type { ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: numbers = [1, 3, 4, 6, 8, 11], target = 10 → [3, 4] (1-based).
 * Hold each plate in turn and halve the plates to its right for its partner:
 *   hold 1, need 9: peek 6 (low 4), peek 11 (high 5), peek 8 (low 5) → lands on 11 ✗
 *   hold 3, need 7: peek 8 (high 4), peek 6 (low 4) → lands on 8 ✗
 *   hold 4, need 6: peek 8 (high 4), peek 6 (high 3) → lands on 6 ✓ → [3, 4]
 */

const plates = [1, 3, 4, 6, 8, 11];

const spec: ScribbleSpec = {
  itemId: 'two-sum-sorted',
  solution: {
    approachId: 'per-index-complement-search',
    label: 'Per-index complement search',
    file: 'variants/per-index-complement-search.go',
  },
  title: 'Two Sum II by partner hunting',
  kicker: 'Hold one plate, then halve the rack to find the plate it needs',
  steps: [
    {
      id: 'story',
      label: 'The dumbbell',
      title: 'Build a 10 kg dumbbell',
      tone: 'teal',
      body: [
        'The gym rack holds six weight plates, sorted from lightest to heaviest: 1, 3, 4, 6, 8 and 11 kg.',
        'Your dumbbell handle takes exactly [[orange|two plates]], and the coach wants [[teal|10 kg]] on the dot. Which two plates?',
      ],
      note: 'Answer with the plates’ **spots** on the rack, counting from 1 — so the lightest plate is spot 1.',
      scene: {
        kind: 'story',
        headline: 'Which two plates make exactly 10 kg?',
        props: [
          { icon: 'shelf', label: 'Plate rack', sub: '1 3 4 6 8 11', tone: 'orange' },
          { icon: 'person', label: 'Coach', sub: 'wants 10 kg', tone: 'teal', badge: '10' },
          { icon: 'magnifier', label: 'Pick two', sub: 'their spots', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'This time: pick one plate, then go looking for its partner.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Two hands, or a partner hunt?',
      tone: 'pink',
      body: [
        'The main way puts one hand on each end of the rack and walks them in.',
        'This way is different: [[pink|hold one plate]], work out the exact weight its partner must have, and [[green|hunt for that one plate]] — by halving the rack, like looking up a word in a dictionary.',
      ],
      note: 'Same rack, same answer — a different way to look.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to find the pair',
        cards: [
          {
            title: 'Two hands',
            lines: ['one hand on each end', 'walk them inwards', 'the main way'],
            value: 'O(n)',
            tone: 'blue',
            icon: 'person',
          },
          {
            title: 'Partner hunt',
            lines: ['hold one plate', 'partner = 10 − plate', 'halve the rack to find it'],
            value: 'O(n log n)',
            tone: 'green',
            icon: 'magnifier',
            wins: true,
          },
        ],
        footer: 'Here we follow the partner hunt.',
      },
    },
    {
      id: 'the-partner',
      label: 'The partner',
      title: 'Every plate has one exact partner',
      tone: 'orange',
      body: [
        'Holding the 1 kg plate, the other plate must weigh [[orange|10 − 1 = 9 kg]]. Not roughly 9 — exactly 9. That number is the **complement**.',
        'And it can only sit to the [[teal|right]] of the plate you hold: every plate on the left already had its turn.',
      ],
      note: 'One plate held → one number to look for → one search.',
      scene: {
        kind: 'array',
        headline: 'What each plate needs',
        rows: [
          { label: 'plate', values: plates },
          { label: 'needs', values: [9, 7, 6, 4, 2, -1] },
        ],
        frames: [
          {
            hint: 'Hold the 1 kg plate: its partner must weigh 10 − 1 = 9 kg.',
            marks: [
              { row: 0, from: 0, tone: 'pink', style: 'ring' },
              { row: 1, from: 0, tone: 'orange', style: 'fill' },
            ],
            links: [{ from: [0, 0], to: [1, 0], tone: 'orange', label: '10 − 1' }],
            board: [{ label: 'need', value: '9 kg', tone: 'orange' }],
          },
          {
            hint: 'The 9 can only be to the right, so only spots after the held plate get searched.',
            marks: [
              { row: 0, from: 0, tone: 'pink', style: 'ring' },
              { row: 0, from: 1, to: 5, tone: 'teal', style: 'bracket' },
              { row: 1, from: 0, tone: 'orange', style: 'fill' },
            ],
            board: [
              { label: 'need', value: '9 kg', tone: 'orange' },
              { label: 'search', value: 'indexes 1 to 5', tone: 'teal' },
            ],
            say: { text: 'look only to the right', tone: 'teal' },
          },
        ],
      },
    },
    {
      id: 'hunt-9',
      label: 'Hunt for 9',
      title: 'Halve the rack to hunt for 9',
      tone: 'green',
      body: [
        'Peek at the [[purple|middle]] plate of the search area. Too light? The partner is further right, so drop the left half. Heavy enough? Drop everything after it.',
        'Each peek throws away half of what is left, so a few peeks are enough.',
      ],
      note: '**low** is the first plate still in play; **high** is one past the last.',
      scene: {
        kind: 'array',
        headline: 'Holding 1 kg — need 9 kg',
        rows: [{ values: plates }],
        frames: [
          {
            hint: 'Search area: indexes 1 to 5. high starts one past the end of the rack.',
            pointers: [
              { at: 0, label: 'hold', tone: 'pink' },
              { at: 1, label: 'low', tone: 'blue' },
              { at: 6, label: 'high', tone: 'orange' },
            ],
            marks: [
              { from: 0, tone: 'pink', style: 'ring' },
              { from: 1, to: 5, tone: 'teal', style: 'bracket' },
            ],
            board: [{ label: 'need', value: '9 kg', tone: 'orange' }],
          },
          {
            hint: 'Middle is index 3: 6 kg. Lighter than 9, so the partner is right of it. low jumps to 4.',
            pointers: [
              { at: 0, label: 'hold', tone: 'pink' },
              { at: 1, label: 'low', tone: 'blue' },
              { at: 3, label: 'mid', tone: 'purple' },
              { at: 6, label: 'high', tone: 'orange' },
            ],
            marks: [
              { from: 0, tone: 'pink', style: 'ring' },
              { from: 1, to: 3, tone: 'red', style: 'cross' },
            ],
            board: [
              { label: 'peek', value: '6 kg', tone: 'purple' },
              { label: 'need', value: '9 kg', tone: 'orange' },
            ],
            say: { text: 'too light → low = 4', tone: 'blue' },
          },
          {
            hint: 'Middle of 4..5 is index 5: 11 kg. Heavy enough, so nothing after it matters. high = 5.',
            pointers: [
              { at: 0, label: 'hold', tone: 'pink' },
              { at: 4, label: 'low', tone: 'blue' },
              { at: 5, label: 'mid', tone: 'purple' },
              { at: 6, label: 'high', tone: 'orange' },
            ],
            marks: [
              { from: 0, tone: 'pink', style: 'ring' },
              { from: 1, to: 3, tone: 'faint', style: 'cross' },
              { from: 4, to: 5, tone: 'teal', style: 'bracket' },
            ],
            board: [
              { label: 'peek', value: '11 kg', tone: 'purple' },
              { label: 'need', value: '9 kg', tone: 'orange' },
            ],
            say: { text: 'heavy enough → high = 5', tone: 'orange' },
          },
          {
            hint: 'Only index 4 is left: 8 kg. Still lighter than 9, so low = 5 and low meets high.',
            pointers: [
              { at: 0, label: 'hold', tone: 'pink' },
              { at: 4, label: 'low', tone: 'blue' },
              { at: 4, label: 'mid', tone: 'purple' },
              { at: 5, label: 'high', tone: 'orange' },
            ],
            marks: [
              { from: 0, tone: 'pink', style: 'ring' },
              { from: 1, to: 3, tone: 'faint', style: 'cross' },
              { from: 4, tone: 'red', style: 'cross' },
            ],
            board: [
              { label: 'peek', value: '8 kg', tone: 'purple' },
              { label: 'need', value: '9 kg', tone: 'orange' },
            ],
            say: { text: 'too light → low = 5', tone: 'blue' },
          },
          {
            hint: 'The hunt landed on index 5, but that plate is 11 kg, not 9. The 1 kg plate has no partner.',
            pointers: [
              { at: 0, label: 'hold', tone: 'pink' },
              { at: 5, label: 'low', tone: 'blue' },
            ],
            marks: [
              { from: 0, tone: 'red', style: 'cross' },
              { from: 1, to: 4, tone: 'faint', style: 'cross' },
              { from: 5, tone: 'orange', style: 'ring' },
            ],
            board: [
              { label: 'landed on', value: '11 kg', tone: 'orange' },
              { label: 'need', value: '9 kg', tone: 'orange' },
            ],
            say: { text: '11 ≠ 9 → try the next plate', tone: 'red' },
          },
        ],
      },
    },
    {
      id: 'hunt-7',
      label: 'Hunt for 7',
      title: 'Next plate: 3 kg needs 7',
      tone: 'blue',
      body: [
        'Pick up the next plate, [[pink|3 kg]]. Its partner must weigh 10 − 3 = [[orange|7 kg]], somewhere in indexes 2 to 5.',
        'Two peeks later the hunt lands on 8 kg. Close, but not 7 — so 3 kg has no partner either.',
      ],
      note: 'Landing spot = the first plate that is at least as heavy as the need.',
      scene: {
        kind: 'array',
        headline: 'Holding 3 kg — need 7 kg',
        rows: [{ values: plates }],
        frames: [
          {
            hint: 'Search area: indexes 2 to 5. The 1 kg plate is out of the game.',
            pointers: [
              { at: 1, label: 'hold', tone: 'pink' },
              { at: 2, label: 'low', tone: 'blue' },
              { at: 6, label: 'high', tone: 'orange' },
            ],
            marks: [
              { from: 0, tone: 'faint', style: 'cross' },
              { from: 1, tone: 'pink', style: 'ring' },
              { from: 2, to: 5, tone: 'teal', style: 'bracket' },
            ],
            board: [{ label: 'need', value: '7 kg', tone: 'orange' }],
          },
          {
            hint: 'Middle is index 4: 8 kg. Heavy enough, so high = 4.',
            pointers: [
              { at: 1, label: 'hold', tone: 'pink' },
              { at: 2, label: 'low', tone: 'blue' },
              { at: 4, label: 'mid', tone: 'purple' },
              { at: 6, label: 'high', tone: 'orange' },
            ],
            marks: [
              { from: 0, tone: 'faint', style: 'cross' },
              { from: 1, tone: 'pink', style: 'ring' },
              { from: 5, tone: 'red', style: 'cross' },
            ],
            board: [
              { label: 'peek', value: '8 kg', tone: 'purple' },
              { label: 'need', value: '7 kg', tone: 'orange' },
            ],
            say: { text: 'heavy enough → high = 4', tone: 'orange' },
          },
          {
            hint: 'Middle of 2..3 is index 3: 6 kg. Too light, so low = 4 and low meets high.',
            pointers: [
              { at: 1, label: 'hold', tone: 'pink' },
              { at: 2, label: 'low', tone: 'blue' },
              { at: 3, label: 'mid', tone: 'purple' },
              { at: 4, label: 'high', tone: 'orange' },
            ],
            marks: [
              { from: 0, tone: 'faint', style: 'cross' },
              { from: 1, tone: 'pink', style: 'ring' },
              { from: 2, to: 3, tone: 'red', style: 'cross' },
              { from: 5, tone: 'faint', style: 'cross' },
            ],
            board: [
              { label: 'peek', value: '6 kg', tone: 'purple' },
              { label: 'need', value: '7 kg', tone: 'orange' },
            ],
            say: { text: 'too light → low = 4', tone: 'blue' },
          },
          {
            hint: 'Landed on index 4: 8 kg, not 7. No partner for the 3 kg plate.',
            pointers: [
              { at: 1, label: 'hold', tone: 'pink' },
              { at: 4, label: 'low', tone: 'blue' },
            ],
            marks: [
              { from: 0, to: 1, tone: 'faint', style: 'cross' },
              { from: 2, to: 3, tone: 'faint', style: 'cross' },
              { from: 4, tone: 'orange', style: 'ring' },
              { from: 5, tone: 'faint', style: 'cross' },
            ],
            board: [
              { label: 'landed on', value: '8 kg', tone: 'orange' },
              { label: 'need', value: '7 kg', tone: 'orange' },
            ],
            say: { text: '8 ≠ 7 → try the next plate', tone: 'red' },
          },
        ],
      },
    },
    {
      id: 'hunt-6',
      label: 'Hunt for 6',
      title: 'Next plate: 4 kg needs 6',
      tone: 'green',
      body: [
        'Third plate: [[pink|4 kg]]. Its partner must weigh [[orange|6 kg]], somewhere in indexes 3 to 5.',
        'This time the hunt lands on a plate that weighs exactly 6. Partner found!',
      ],
      note: 'A plate heavy **enough** keeps the hunt going left — it might be the partner itself.',
      scene: {
        kind: 'array',
        headline: 'Holding 4 kg — need 6 kg',
        rows: [{ values: plates }],
        frames: [
          {
            hint: 'Search area: indexes 3 to 5.',
            pointers: [
              { at: 2, label: 'hold', tone: 'pink' },
              { at: 3, label: 'low', tone: 'blue' },
              { at: 6, label: 'high', tone: 'orange' },
            ],
            marks: [
              { from: 0, to: 1, tone: 'faint', style: 'cross' },
              { from: 2, tone: 'pink', style: 'ring' },
              { from: 3, to: 5, tone: 'teal', style: 'bracket' },
            ],
            board: [{ label: 'need', value: '6 kg', tone: 'orange' }],
          },
          {
            hint: 'Middle is index 4: 8 kg. Heavy enough, so high = 4.',
            pointers: [
              { at: 2, label: 'hold', tone: 'pink' },
              { at: 3, label: 'low', tone: 'blue' },
              { at: 4, label: 'mid', tone: 'purple' },
              { at: 6, label: 'high', tone: 'orange' },
            ],
            marks: [
              { from: 0, to: 1, tone: 'faint', style: 'cross' },
              { from: 2, tone: 'pink', style: 'ring' },
              { from: 5, tone: 'red', style: 'cross' },
            ],
            board: [
              { label: 'peek', value: '8 kg', tone: 'purple' },
              { label: 'need', value: '6 kg', tone: 'orange' },
            ],
            say: { text: 'heavy enough → high = 4', tone: 'orange' },
          },
          {
            hint: 'Only index 3 is left: 6 kg. Heavy enough again, so high = 3 and high meets low.',
            pointers: [
              { at: 2, label: 'hold', tone: 'pink' },
              { at: 3, label: 'low', tone: 'blue' },
              { at: 3, label: 'mid', tone: 'purple' },
              { at: 4, label: 'high', tone: 'orange' },
            ],
            marks: [
              { from: 0, to: 1, tone: 'faint', style: 'cross' },
              { from: 2, tone: 'pink', style: 'ring' },
              { from: 4, to: 5, tone: 'faint', style: 'cross' },
            ],
            board: [
              { label: 'peek', value: '6 kg', tone: 'purple' },
              { label: 'need', value: '6 kg', tone: 'orange' },
            ],
            say: { text: 'heavy enough → high = 3', tone: 'orange' },
          },
          {
            hint: 'Landed on index 3: exactly 6 kg! Indexes 2 and 3 are spots 3 and 4.',
            pointers: [
              { at: 2, label: 'hold', tone: 'pink' },
              { at: 3, label: 'low', tone: 'blue' },
            ],
            marks: [
              { from: 0, to: 1, tone: 'faint', style: 'cross' },
              { from: 2, to: 3, tone: 'pink', style: 'ring' },
              { from: 4, to: 5, tone: 'faint', style: 'cross' },
            ],
            board: [
              { label: 'landed on', value: '6 kg', tone: 'pink' },
              { label: 'need', value: '6 kg', tone: 'orange' },
            ],
            say: { text: '6 = 6 → return [3, 4]', tone: 'pink' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Read the answer',
      tone: 'pink',
      body: [
        'The 4 kg plate and its partner, the 6 kg plate, make [[pink|10 kg]]. They sit at indexes 2 and 3, which are spots **3 and 4** counting from 1.',
        'If no held plate ever found its partner, the code returns nil.',
      ],
      note: 'Answer: [3, 4]. Three plates held, seven peeks in all.',
      scene: {
        kind: 'array',
        headline: 'Spots 3 and 4',
        rows: [{ values: plates }],
        frames: [
          {
            hint: '4 + 6 = 10 at indexes 2 and 3 → spots 3 and 4.',
            marks: [
              { from: 2, to: 3, tone: 'pink', style: 'fill' },
              { from: 2, to: 3, tone: 'pink', style: 'ring' },
              { from: 0, to: 1, tone: 'faint', style: 'cross' },
            ],
            board: [{ label: 'answer', value: '[3, 4]', tone: 'pink' }],
            say: { text: '4 kg + 6 kg = 10 kg ✓', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'cost',
      label: 'How many peeks',
      title: 'A search for every plate',
      tone: 'purple',
      body: [
        'Each held plate costs one halving search, about **log n** peeks. With n plates that is up to n × log n peeks.',
        'That is quick — but the two-hands walk needs at most n − 1 moves, so it wins on huge racks.',
      ],
      note: 'Halving 1 million plates takes only about 20 peeks.',
      scene: {
        kind: 'growth',
        headline: 'Most peeks the partner hunt can need',
        rows: [
          { left: '6 plates', right: '6 × 3 = 18 peeks' },
          { left: '1,000 plates', right: '1,000 × 10 peeks' },
          { left: '1 million', right: '~20 million peeks' },
        ],
        mood: 'happy',
        footer: 'Two hands: at most 5, 999 or 999,999 moves.',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'The outer loop holds each plate in turn. complement is the partner’s weight, and the inner loop is the halving hunt with low and high.',
      ],
      note: 'The hunt only checks the plate it lands on — the one it can be.',
      scene: {
        kind: 'code',
        code: 'func twoSum(numbers []int, target int) []int {\n\tfor left, value := range numbers {\n\t\tcomplement := target - value\n\t\tlow, high := left+1, len(numbers)\n\t\tfor low < high {\n\t\t\tmiddle := low + (high-low)/2\n\t\t\tif numbers[middle] < complement {\n\t\t\t\tlow = middle + 1\n\t\t\t} else {\n\t\t\t\thigh = middle\n\t\t\t}\n\t\t}\n\t\tif low < len(numbers) && numbers[low] == complement {\n\t\t\treturn []int{left + 1, low + 1}\n\t\t}\n\t}\n\treturn nil\n}\n',
        notes: [
          {
            match: 'for left, value := range numbers',
            note: 'hold each plate in turn',
            tone: 'pink',
            role: 'loop',
            why: 'Instead of two hands walking in, each plate takes a turn and hunts for its own partner.',
          },
          {
            match: 'complement := target - value',
            note: 'the partner’s exact weight',
            tone: 'orange',
            role: 'update',
            why: 'Holding 4 kg, the partner must weigh exactly 10 − 4 = 6 kg.',
          },
          {
            match: 'low, high := left+1, len(numbers)',
            note: 'search only to the right',
            tone: 'teal',
            role: 'setup',
            why: 'Plates to the left already had their turn, and a plate cannot pair with itself.',
          },
          {
            match: 'for low < high',
            note: 'halve until one spot is left',
            tone: 'purple',
            role: 'loop',
            why: 'Each peek halves the search, so a hunt takes about log n peeks — n × log n in all.',
          },
          {
            match: 'middle := low + (high-low)/2',
            note: 'peek at the middle plate',
            tone: 'purple',
            role: 'lookup',
            why: 'The rack is sorted, so the middle plate tells us which half the partner is in.',
          },
          {
            match: 'if numbers[middle] < complement',
            note: 'lighter than the partner?',
            tone: 'purple',
            role: 'compare',
            why: 'A plate lighter than needed means the partner can only be further right.',
          },
          {
            match: 'low = middle + 1',
            note: 'too light: drop the left half',
            tone: 'blue',
            role: 'move',
            why: 'The middle plate and everything before it are too light, so skip past them.',
          },
          {
            match: 'high = middle',
            note: 'heavy enough: drop what is after',
            tone: 'orange',
            role: 'move',
            why: 'The middle might be the partner itself, so high stops on it instead of skipping past.',
          },
          {
            match: 'if low < len(numbers) && numbers[low] == complement',
            note: 'is the landing plate the partner?',
            tone: 'green',
            role: 'compare',
            why: 'The hunt lands on the first plate heavy enough; it is only the partner if it weighs exactly that much.',
          },
          {
            match: 'return []int{left + 1, low + 1}',
            note: 'found: spots count from 1',
            tone: 'pink',
            role: 'result',
            why: 'The 4 and the 6 sit at indexes 2 and 3, so the answer is spots [3, 4].',
          },
          {
            match: 'return nil',
            note: 'no plate had a partner',
            tone: 'red',
            role: 'result',
            why: 'Every plate hunted and none found its exact partner, so there is no pair.',
          },
        ],
        cost: {
          time: 'a halving search per plate → O(n log n)',
          space: 'a few numbers: left, low, high → O(1)',
        },
      },
    },
  ],
};

export default spec;
