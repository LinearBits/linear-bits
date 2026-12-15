import type { ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example (same presses as the reference; dice rolls fixed by hand, the same
 * rolls as the reference: rand.Intn gives 2, then 1):
 *   insert(4) true [4] · insert(7) true [4 7] · insert(9) true [4 7 9] ·
 *   insert(7) false (search lands on spot 1, which holds 7) · getRandom() → spot 2 → 9 ·
 *   remove(4) true [7 9] (7 and 9 slide left) · remove(5) false (lands on spot 0: 7) ·
 *   getRandom() → spot 1 → 9 · remove(7) true [9] (9 slides left).
 * From the Go run. The second dice answer is 9, not the reference's 7: the same
 * roll lands on a different prize because this shelf is kept in number order.
 * Search for 7 in [4 7 9] (sort.SearchInts): peek spot 1 (7 ≥ 7 → high 1),
 * peek spot 0 (4 < 7 → low 1) → spot 1.
 */

const _ = '';

const spec: ScribbleSpec = {
  itemId: 'prep-design-insert-delete-getrandom-o1',
  solution: {
    approachId: 'sorted-values-baseline',
    label: 'Sorted values baseline',
    file: 'variants/sorted-values-baseline.go',
  },
  title: 'GetRandom with a sorted shelf',
  kicker: 'Keep the prizes in number order: easy to find, but every change slides them',
  steps: [
    {
      id: 'story',
      label: 'The prize shelf',
      title: 'A lucky-dip prize shelf',
      tone: 'teal',
      body: [
        'At the school fair, prizes sit on a [[teal|shelf]] in spots 0, 1, 2… Every prize has a number, and no two prizes share a number.',
        'All day long, prizes get added and taken away. And people play the [[purple|lucky dip]]: a dice picks a spot, and you win the prize in it.',
      ],
      note: 'Every prize must have the **same** chance in the lucky dip. The queue is long, so every button must be instant.',
      scene: {
        kind: 'story',
        headline: 'Add, take away, lucky dip',
        props: [
          { icon: 'gift', label: 'Prizes', sub: 'numbered 4, 7, 9…', tone: 'orange' },
          { icon: 'shelf', label: 'Prize shelf', sub: 'spots 0, 1, 2…', tone: 'teal' },
          { icon: 'dice', label: 'Lucky dip', sub: 'same chance each', tone: 'purple' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'add, take away', tone: 'faint' },
          { from: 2, to: 1, label: 'pick a spot', tone: 'faint', dashed: true },
        ],
        footer: 'This time: keep the prizes in number order on the shelf.',
      },
    },
    {
      id: 'buttons',
      label: 'Three buttons',
      title: 'The shelf has three buttons',
      tone: 'blue',
      body: [
        '[[green|insert(val)]] adds prize val and answers true. If val is already on the shelf, nothing changes and it answers false.',
        '[[orange|remove(val)]] takes prize val away: true if it was there, false if not. [[purple|getRandom()]] plays the lucky dip and answers the prize it lands on.',
      ],
      note: 'true means “yes, the shelf changed”. false means “nothing to do”.',
      scene: {
        kind: 'cards',
        headline: 'Press a button, the shelf answers',
        cards: [
          {
            title: 'insert(val)',
            lines: ['add a prize', 'new → true', 'had it → false'],
            tone: 'green',
            icon: 'gift',
          },
          {
            title: 'remove(val)',
            lines: ['take it away', 'had it → true', 'not there → false'],
            tone: 'orange',
            icon: 'box',
          },
          {
            title: 'getRandom()',
            lines: ['lucky dip', 'every prize has', 'the same chance'],
            tone: 'purple',
            icon: 'dice',
          },
        ],
        footer: 'The puzzle asks for all three to be instant.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'A notebook, or a tidy shelf?',
      tone: 'pink',
      body: [
        'The main way keeps a notebook of where each prize sits, and fills a hole by moving the **last** prize into it. Every button is instant.',
        'This way has no notebook. It keeps the shelf in [[green|number order]], so a halving search finds any prize. But adding or taking away makes the prizes after it [[red|slide over]]. It breaks the “instant” rule: it is the simple **baseline** to compare with.',
      ],
      note: 'The lucky dip stays instant here too: the shelf has no gaps, so any rolled spot holds a prize.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to run the shelf',
        cards: [
          {
            title: 'Swap + notebook',
            lines: ['notebook: prize → spot', 'last prize fills the hole', 'the main way'],
            value: 'O(1)',
            tone: 'blue',
            icon: 'book',
          },
          {
            title: 'Sorted shelf',
            lines: [
              'prizes in number order',
              'halving search finds them',
              'add or remove: others slide',
            ],
            value: 'O(n)',
            tone: 'green',
            icon: 'shelf',
            wins: true,
          },
        ],
        footer: 'Cost of insert and remove. Both roll the dice in O(1).',
      },
    },
    {
      id: 'key-idea',
      label: 'Halving search',
      title: 'Find a prize by halving the shelf',
      tone: 'orange',
      body: [
        'Because the shelf is in order, a halving search lands on the [[orange|first prize at least as big as val]]. If that spot holds val, the prize is on the shelf.',
        'If it holds something else, or the search runs off the end, val is not there, and the landing spot is exactly where val **would** go.',
      ],
      note: '**low** is the first spot still in play; **high** is one past the last. They meet at the landing spot.',
      scene: {
        kind: 'array',
        headline: 'Is prize 7 on the shelf 4, 7, 9?',
        rows: [{ label: 'shelf', values: [4, 7, 9] }],
        frames: [
          {
            hint: 'Search all 3 spots: low = 0, high = 3 (one past the last spot).',
            pointers: [
              { at: 0, label: 'low', tone: 'blue' },
              { at: 3, label: 'high', tone: 'orange' },
            ],
            marks: [{ from: 0, to: 2, tone: 'teal', style: 'bracket' }],
            board: [{ label: 'looking for', value: '7', tone: 'orange' }],
          },
          {
            hint: 'Peek at spot 1: 7. At least 7, so the landing spot is here or before. high = 1.',
            pointers: [
              { at: 0, label: 'low', tone: 'blue' },
              { at: 1, label: 'peek', tone: 'purple' },
              { at: 1, label: 'high', tone: 'orange' },
            ],
            marks: [
              { from: 1, tone: 'purple', style: 'ring' },
              { from: 2, tone: 'faint', style: 'cross' },
            ],
            board: [
              { label: 'peek', value: '7 ≥ 7', tone: 'purple' },
              { label: 'high', value: '1', tone: 'orange' },
            ],
          },
          {
            hint: 'Peek at spot 0: 4. Smaller than 7, so low = 1. low meets high: land on spot 1.',
            pointers: [
              { at: 0, label: 'peek', tone: 'purple' },
              { at: 1, label: 'low', tone: 'blue' },
              { at: 1, label: 'high', tone: 'orange' },
            ],
            marks: [
              { from: 0, tone: 'faint', style: 'cross' },
              { from: 2, tone: 'faint', style: 'cross' },
            ],
            board: [
              { label: 'peek', value: '4 < 7', tone: 'purple' },
              { label: 'low', value: '1', tone: 'blue' },
            ],
          },
          {
            hint: 'Spot 1 holds 7: prize 7 is on the shelf. Two peeks, not a walk along the shelf.',
            pointers: [{ at: 1, label: 'land', tone: 'green' }],
            marks: [{ from: 1, tone: 'green', style: 'fill' }],
            board: [
              { label: 'landed on', value: 'spot 1', tone: 'green' },
              { label: 'holds', value: '7 ✓', tone: 'green' },
            ],
            say: { text: 'finding is quick; changing the shelf is not', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'walk-fill',
      label: 'Fill the shelf',
      title: 'Five button presses',
      tone: 'green',
      body: [
        'Start with an empty shelf. Each frame is one button press. Every press begins with the halving search, and the [[green|spot]] arrow is where it lands.',
        'Paper can’t roll a real dice, so for the lucky dip we pick the roll ourselves: the same rolls as the main way.',
      ],
      note: 'Here each new prize is the biggest so far, so it lands past the end and nobody slides.',
      scene: {
        kind: 'array',
        headline: 'An empty shelf',
        rows: [{ label: 'shelf', values: [_, _, _] }],
        frames: [
          {
            hint: 'insert(4): the shelf is empty, so the search lands on spot 0. 4 goes there.',
            values: [[4, _, _]],
            pointers: [{ at: 0, label: 'spot', tone: 'green' }],
            marks: [{ from: 0, tone: 'green', style: 'fill' }],
            board: [
              { label: 'call', value: 'insert(4)', tone: 'green' },
              { label: 'gives', value: 'true', tone: 'green' },
            ],
          },
          {
            hint: 'insert(7): 4 is smaller, so the search lands past the end, on spot 1. 7 goes there.',
            values: [[4, 7, _]],
            pointers: [{ at: 1, label: 'spot', tone: 'green' }],
            marks: [{ from: 1, tone: 'green', style: 'fill' }],
            board: [
              { label: 'call', value: 'insert(7)', tone: 'green' },
              { label: 'gives', value: 'true', tone: 'green' },
            ],
          },
          {
            hint: 'insert(9): the biggest yet, so it lands on spot 2 at the end. Still in order.',
            values: [[4, 7, 9]],
            pointers: [{ at: 2, label: 'spot', tone: 'green' }],
            marks: [{ from: 2, tone: 'green', style: 'fill' }],
            board: [
              { label: 'call', value: 'insert(9)', tone: 'green' },
              { label: 'gives', value: 'true', tone: 'green' },
            ],
          },
          {
            hint: 'insert(7): the search lands on spot 1, and spot 1 already holds 7. Nothing changes.',
            pointers: [{ at: 1, label: 'spot', tone: 'red' }],
            marks: [{ from: 1, tone: 'red', style: 'ring' }],
            board: [
              { label: 'call', value: 'insert(7)', tone: 'green' },
              { label: 'gives', value: 'false', tone: 'red' },
            ],
          },
          {
            hint: 'getRandom(): 3 prizes, so roll a dice numbered 0 to 2. We pick 2: spot 2 holds 9.',
            pointers: [{ at: 2, label: 'dice', tone: 'purple' }],
            marks: [{ from: 2, tone: 'purple', style: 'fill' }],
            board: [
              { label: 'call', value: 'getRandom()', tone: 'purple' },
              { label: 'dice', value: 'rolls 2', tone: 'purple' },
              { label: 'gives', value: '9', tone: 'purple' },
            ],
          },
        ],
      },
    },
    {
      id: 'walk-remove',
      label: 'Take prizes away',
      title: 'Four more presses',
      tone: 'orange',
      body: [
        'Now taking prizes away. With no notebook and no swap, the hole is closed the slow way: every prize after it [[red|slides one spot left]].',
        'Watch the second lucky dip: the same roll as the main way lands on a different prize, because this shelf is in a different order.',
      ],
      note: 'The shelf never has a gap, so every roll of the dice still lands on a real prize.',
      scene: {
        kind: 'array',
        headline: 'The shelf holds 4, 7, 9',
        rows: [{ label: 'shelf', values: [4, 7, 9] }],
        frames: [
          {
            hint: 'Where we left off: prizes 4, 7, 9, in number order.',
            board: [{ label: 'shelf', value: '3 prizes' }],
          },
          {
            hint: 'remove(4): the search lands on spot 0, and spot 0 holds 4. Found it.',
            pointers: [{ at: 0, label: 'spot', tone: 'orange' }],
            marks: [{ from: 0, tone: 'red', style: 'cross' }],
            board: [{ label: 'call', value: 'remove(4)', tone: 'orange' }],
          },
          {
            hint: '7 and 9 each slide one spot left to close the hole. The shelf is one spot shorter.',
            values: [[7, 9, _]],
            hops: [
              { from: 1, to: 0, tone: 'red', label: 'slide' },
              { from: 2, to: 1, tone: 'red', label: 'slide' },
            ],
            board: [
              { label: 'call', value: 'remove(4)', tone: 'orange' },
              { label: 'gives', value: 'true', tone: 'green' },
              { label: 'slides', value: '2', tone: 'red' },
            ],
          },
          {
            hint: 'remove(5): the search lands on spot 0, but it holds 7, not 5. Nothing to take away.',
            pointers: [{ at: 0, label: 'spot', tone: 'red' }],
            marks: [{ from: 0, tone: 'red', style: 'ring' }],
            board: [
              { label: 'call', value: 'remove(5)', tone: 'orange' },
              { label: 'gives', value: 'false', tone: 'red' },
            ],
          },
          {
            hint: 'getRandom(): 2 prizes, so roll 0 to 1. We pick 1, like the main way: spot 1 holds 9.',
            pointers: [{ at: 1, label: 'dice', tone: 'purple' }],
            marks: [{ from: 1, tone: 'purple', style: 'fill' }],
            board: [
              { label: 'call', value: 'getRandom()', tone: 'purple' },
              { label: 'dice', value: 'rolls 1', tone: 'purple' },
              { label: 'gives', value: '9', tone: 'purple' },
            ],
          },
          {
            hint: 'remove(7): it is in spot 0, so 9 slides left into the hole. One prize left.',
            values: [[9, _, _]],
            pointers: [{ at: 0, label: 'spot', tone: 'orange' }],
            hops: [{ from: 1, to: 0, tone: 'red', label: 'slide' }],
            board: [
              { label: 'call', value: 'remove(7)', tone: 'orange' },
              { label: 'gives', value: 'true', tone: 'green' },
              { label: 'slides', value: '1', tone: 'red' },
            ],
            say: { text: 'removing near the front moves almost everyone', tone: 'red' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answers',
      title: 'What each button said',
      tone: 'pink',
      body: [
        'Nine presses, nine answers. insert and remove said true and false at the same presses as the main way.',
        'The lucky dip said 9, then 9. With the main way the second roll gave 7, because there the shelf read 9, 7. Both are fair: each prize had the same chance.',
      ],
      note: 'Answers: true, true, true, false, 9, true, false, 9, true.',
      scene: {
        kind: 'array',
        headline: 'Each press and its answer',
        showIndex: false,
        rows: [
          { label: 'press', values: ['+4', '+7', '+9', '+7', 'dice', '−4', '−5', 'dice', '−7'] },
          { label: 'answer', values: ['✓', '✓', '✓', '✗', 9, '✓', '✗', 9, '✓'] },
        ],
        frames: [
          {
            hint: '+ is insert, − is remove, dice is getRandom. ✓ means true, ✗ means false.',
            marks: [
              { row: 1, from: 0, to: 2, tone: 'green', style: 'fill' },
              { row: 1, from: 3, tone: 'red', style: 'ring' },
              { row: 1, from: 4, tone: 'purple', style: 'fill' },
              { row: 1, from: 5, tone: 'green', style: 'fill' },
              { row: 1, from: 6, tone: 'red', style: 'ring' },
              { row: 1, from: 7, tone: 'purple', style: 'fill' },
              { row: 1, from: 8, tone: 'green', style: 'fill' },
            ],
            board: [
              { label: 'changed', value: '5 times', tone: 'green' },
              { label: 'no change', value: '2 times', tone: 'red' },
              { label: 'lucky dip', value: '9, then 9', tone: 'purple' },
            ],
          },
        ],
      },
    },
    {
      id: 'cost',
      label: 'How many slides',
      title: 'Long shelves, long slides',
      tone: 'red',
      body: [
        'Finding a prize takes a few peeks. But a new small prize, or a prize leaving near the front, makes almost every other prize **slide**.',
        'With n prizes, one insert or remove can mean up to about n slides. The main way’s swap trick needs one move, however long the shelf.',
      ],
      note: 'That is why this is only a baseline: correct answers, but not the instant buttons the puzzle asks for.',
      scene: {
        kind: 'growth',
        headline: 'Most slides for one insert or remove',
        rows: [
          { left: '3 prizes', right: 'up to 3 slides' },
          { left: '1,000 prizes', right: 'up to 1,000 slides' },
          { left: '1 million', right: 'up to 1 million' },
        ],
        mood: 'worried',
        footer: 'Swap + notebook: 1 move, every time.',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'The shelf is a Go slice, values, always in number order. sort.SearchInts is the halving search; copy does the sliding, right to make room or left to close a hole.',
      ],
      note: 'rand.Intn(n) rolls a dice with spots 0 to n − 1.',
      scene: {
        kind: 'code',
        code: 'package main\n\nimport (\n\t"math/rand"\n\t"sort"\n)\n\ntype RandomizedSet struct {\n\tvalues []int\n}\n\nfunc Constructor() RandomizedSet {\n\treturn RandomizedSet{}\n}\n\nfunc (s *RandomizedSet) Insert(val int) bool {\n\tindex := sort.SearchInts(s.values, val)\n\tif index < len(s.values) && s.values[index] == val {\n\t\treturn false\n\t}\n\ts.values = append(s.values, 0)\n\tcopy(s.values[index+1:], s.values[index:])\n\ts.values[index] = val\n\treturn true\n}\n\nfunc (s *RandomizedSet) Remove(val int) bool {\n\tindex := sort.SearchInts(s.values, val)\n\tif index == len(s.values) || s.values[index] != val {\n\t\treturn false\n\t}\n\tcopy(s.values[index:], s.values[index+1:])\n\ts.values = s.values[:len(s.values)-1]\n\treturn true\n}\n\nfunc (s *RandomizedSet) GetRandom() int {\n\treturn s.values[rand.Intn(len(s.values))]\n}',
        notes: [
          {
            match: 'values []int',
            note: 'the shelf, prizes in number order',
            tone: 'teal',
            role: 'setup',
            why: 'No notebook: number order alone lets a halving search find prizes, at the cost of slides on every change.',
          },
          {
            match: 'return RandomizedSet{}',
            note: 'an empty shelf',
            tone: 'teal',
            role: 'result',
            why: 'A nil slice is an empty shelf; append grows it.',
          },
          {
            match: 'index := sort.SearchInts(s.values, val)',
            note: 'halving search: the landing spot',
            tone: 'orange',
            role: 'lookup',
            why: 'The landing spot is the first prize ≥ val — where val is, or where it would go.',
          },
          {
            match: 'if index < len(s.values) && s.values[index] == val {',
            note: 'already on the shelf? say false',
            tone: 'red',
            role: 'guard',
            why: 'No two prizes share a number, so a repeat insert must change nothing.',
          },
          {
            match: 'return false',
            note: 'gives: false',
            tone: 'red',
            role: 'result',
            why: 'The rules say insert answers false when the prize was already there.',
          },
          {
            match: 's.values = append(s.values, 0)',
            note: 'grow the shelf by one spot',
            tone: 'green',
            role: 'push',
            why: 'One more spot at the end gives the bigger prizes room to slide.',
          },
          {
            match: 'copy(s.values[index+1:], s.values[index:])',
            note: 'bigger prizes slide one spot right',
            tone: 'red',
            role: 'move',
            why: "Keeping number order means up to n slides — the main way's notebook avoids this.",
          },
          {
            match: 's.values[index] = val',
            note: 'the new prize drops into its spot',
            tone: 'green',
            role: 'store',
            why: 'The freed spot sits exactly where number order needs val.',
          },
          {
            match: 'return true',
            note: 'gives: true',
            tone: 'green',
            role: 'result',
            why: 'A new prize was added.',
          },
          {
            match: 'index := sort.SearchInts(s.values, val)',
            note: 'search for the prize to take away',
            tone: 'orange',
            role: 'lookup',
            why: 'If val is on the shelf, number order says it must be at this spot.',
          },
          {
            match: 'if index == len(s.values) || s.values[index] != val {',
            note: 'not on the shelf? say false',
            tone: 'red',
            role: 'guard',
            why: "Running off the end or landing on another prize both mean val isn't here.",
          },
          {
            match: 'return false',
            note: 'gives: false',
            tone: 'red',
            role: 'result',
            why: 'Nothing to remove, so the shelf stays as it is.',
          },
          {
            match: 'copy(s.values[index:], s.values[index+1:])',
            note: 'later prizes slide one spot left',
            tone: 'red',
            role: 'move',
            why: 'Without the swap trick, the hole is closed by sliding everything after it.',
          },
          {
            match: 's.values = s.values[:len(s.values)-1]',
            note: 'the shelf gets one spot shorter',
            tone: 'orange',
            role: 'update',
            why: 'The last spot is now a duplicate after the slide, so it is cut off.',
          },
          {
            match: 'return true',
            note: 'gives: true',
            tone: 'orange',
            role: 'result',
            why: 'The prize was there and is gone.',
          },
          {
            match: 'return s.values[rand.Intn(len(s.values))]',
            note: 'roll the dice for a spot',
            tone: 'purple',
            role: 'result',
            why: 'Every spot is equally likely, so each prize has the same chance whatever order the shelf is in.',
          },
        ],
        cost: {
          time: 'insert, remove: search + slides → O(n). getRandom: O(1)',
          space: 'one spot per prize on the shelf → O(n)',
        },
      },
    },
  ],
};

export default spec;
