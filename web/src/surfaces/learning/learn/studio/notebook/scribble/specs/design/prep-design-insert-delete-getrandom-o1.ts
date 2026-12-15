import type { ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example (catalog Python, dice rolls fixed by hand: rand.Intn gives 2, then 1):
 *   insert(4) true [4] · insert(7) true [4 7] · insert(9) true [4 7 9] ·
 *   insert(7) false · getRandom() → spot 2 → 9 ·
 *   remove(4) true [9 7] {7:1, 9:0} · remove(5) false ·
 *   getRandom() → spot 1 → 7 · remove(7) true [9] {9:0}.
 * The shelf row is the slice (spots 0–2). The notebook row is the map: one
 * line per prize ever added, kept in its own box, crossed out when it leaves,
 * with an arrow (link) up to the spot it names.
 */

const _ = '';

const spec: ScribbleSpec = {
  itemId: 'prep-design-insert-delete-getrandom-o1',
  title: 'How Insert Delete GetRandom works',
  kicker: 'A prize shelf with no gaps, a notebook of spots, and a lucky-dip dice',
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
        footer: 'Each prize number is on the shelf at most once.',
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
        footer: 'All three must be instant, even with a million prizes.',
      },
    },
    {
      id: 'one-helper',
      label: 'Shelf or notebook?',
      title: 'One helper is not enough',
      tone: 'pink',
      body: [
        'A shelf alone: the lucky dip is easy (roll for a spot). But to remove a prize you must hunt for it, then [[red|slide every prize after it]] to close the gap.',
        'A notebook alone (a **map**: look up a prize number, read its line instantly) adds and removes fast. But it has no spots for the dice to land on.',
      ],
      note: 'The trick: use both, so each one covers the other’s weak spot.',
      scene: {
        kind: 'cards',
        headline: 'Which helper does all three fast?',
        cards: [
          {
            title: 'Shelf only',
            lines: ['dice: easy', 'remove: hunt,', 'then slide'],
            value: 'slow',
            tone: 'red',
            icon: 'shelf',
          },
          {
            title: 'Notebook only',
            lines: ['add, remove: fast', 'but no spots for', 'the dice to pick'],
            value: 'slow',
            tone: 'orange',
            icon: 'book',
          },
          {
            title: 'Both helpers',
            lines: ['notebook: where', 'shelf: no gaps', 'dice: any spot'],
            value: 'instant',
            tone: 'green',
            icon: 'dice',
            wins: true,
          },
        ],
        footer: 'First, why is removing from a shelf slow?',
      },
    },
    {
      id: 'slow-remove',
      label: 'Sliding is slow',
      title: 'Removing leaves a hole',
      tone: 'red',
      body: [
        'The shelf holds 4, 7, 9 and we remove 4. Spot 0 is now an empty hole, and the dice might land on it!',
        'Closing the gap by sliding means 7 and 9 each move one spot left. With a million prizes, removing the first one means [[red|999,999 slides]].',
      ],
      note: 'Worse: with a notebook too, every prize that slid is in a new spot, so every one of their lines must be fixed.',
      scene: {
        kind: 'array',
        headline: 'Remove 4 the slow way',
        rows: [{ label: 'shelf', values: [4, 7, 9] }],
        frames: [
          {
            hint: 'Remove 4. It was in spot 0, so spot 0 is now a hole the dice could land on.',
            marks: [{ from: 0, tone: 'red', style: 'cross' }],
            board: [{ label: 'hole at', value: 'spot 0', tone: 'red' }],
          },
          {
            hint: 'Slide 7 into spot 0 and 9 into spot 1. Two moves here; a long shelf means many.',
            values: [[7, 9, _]],
            hops: [
              { from: 1, to: 0, tone: 'red', label: 'slide' },
              { from: 2, to: 1, tone: 'red', label: 'slide' },
            ],
            board: [{ label: 'slides', value: '2', tone: 'red' }],
            say: { text: 'every prize after the hole has to move', tone: 'red' },
          },
        ],
      },
    },
    {
      id: 'fill-hole',
      label: 'Fill the hole',
      title: 'The last prize fills the hole',
      tone: 'green',
      body: [
        'The shelf’s order doesn’t matter. It only needs no gaps. So when a prize leaves, the [[green|last prize jumps into the hole]]. One move, however long the shelf is.',
        'The **notebook** has one line per prize: 4→0 means prize 4 is in spot 0, and an arrow points there. It finds the hole instantly. Then the leaver’s line is crossed out and only the jumper’s line changes.',
      ],
      note: 'Remove = look up the spot, move the last prize there, fix its notebook line, cross out the leaver, make the shelf one shorter.',
      scene: {
        kind: 'array',
        headline: 'Remove 4 the smart way',
        rows: [
          { label: 'shelf', values: [4, 7, 9] },
          { label: 'notebook', values: ['4→0', '7→1', '9→2'], showIndex: false },
        ],
        frames: [
          {
            hint: 'remove(4): find 4’s line in the notebook. It says 4→0: prize 4 is in spot 0.',
            marks: [
              { row: 1, from: 0, tone: 'orange', style: 'fill' },
              { row: 0, from: 0, tone: 'orange', style: 'ring' },
            ],
            links: [{ from: [1, 0], to: [0, 0], tone: 'orange' }],
            board: [{ label: '4 is in', value: 'spot 0', tone: 'orange' }],
          },
          {
            hint: 'The last prize, 9, jumps into the hole at spot 0. The shelf is one spot shorter now.',
            values: [
              [9, 7, _],
              ['4→0', '7→1', '9→2'],
            ],
            hops: [{ from: 2, to: 0, tone: 'green', label: 'jump' }],
            board: [{ label: 'prizes moved', value: '1', tone: 'green' }],
          },
          {
            hint: 'Fix the notebook: cross out 4’s line, and 9’s line now says 9→0.',
            values: [
              [9, 7, _],
              [_, '7→1', '9→0'],
            ],
            marks: [{ row: 0, from: 0, tone: 'green', style: 'ring' }],
            links: [{ from: [1, 2], to: [0, 0], tone: 'green' }],
            board: [
              { label: 'lines fixed', value: '1', tone: 'green' },
              { label: 'shelf', value: '2 prizes' },
            ],
            say: { text: 'one jump + one notebook fix, however long the shelf', tone: 'green' },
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
        'Start with an empty shelf. Each frame is one button press. Watch the **shelf**, and the **notebook** under it with an arrow from each line to its spot.',
        'Paper can’t roll a real dice, so for the lucky dip we pick the roll ourselves and say it in the hint.',
      ],
      note: 'A new prize goes in the first empty spot. Its number is “how many prizes there are”.',
      scene: {
        kind: 'array',
        headline: 'An empty shelf',
        rows: [
          { label: 'shelf', values: [_, _, _] },
          { label: 'notebook', values: [_, _, _], showIndex: false },
        ],
        frames: [
          {
            hint: 'insert(4): no 4 in the notebook. 4 goes in spot 0, and we write 4→0.',
            values: [
              [4, _, _],
              ['4→0', _, _],
            ],
            marks: [{ row: 0, from: 0, tone: 'green', style: 'fill' }],
            links: [{ from: [1, 0], to: [0, 0], tone: 'green' }],
            board: [
              { label: 'call', value: 'insert(4)', tone: 'green' },
              { label: 'gives', value: 'true', tone: 'green' },
            ],
          },
          {
            hint: 'insert(7): new prize. 1 prize already, so 7 goes in spot 1. Write 7→1.',
            values: [
              [4, 7, _],
              ['4→0', '7→1', _],
            ],
            marks: [{ row: 0, from: 1, tone: 'green', style: 'fill' }],
            links: [{ from: [1, 1], to: [0, 1], tone: 'green' }],
            board: [
              { label: 'call', value: 'insert(7)', tone: 'green' },
              { label: 'gives', value: 'true', tone: 'green' },
            ],
          },
          {
            hint: 'insert(9): 2 prizes already, so 9 goes in spot 2. Write 9→2. No gaps anywhere.',
            values: [
              [4, 7, 9],
              ['4→0', '7→1', '9→2'],
            ],
            marks: [{ row: 0, from: 2, tone: 'green', style: 'fill' }],
            links: [{ from: [1, 2], to: [0, 2], tone: 'green' }],
            board: [
              { label: 'call', value: 'insert(9)', tone: 'green' },
              { label: 'gives', value: 'true', tone: 'green' },
            ],
          },
          {
            hint: 'insert(7): the notebook already has a line for 7. Nothing changes.',
            marks: [
              { row: 1, from: 1, tone: 'red', style: 'ring' },
              { row: 0, from: 1, tone: 'red', style: 'ring' },
            ],
            links: [{ from: [1, 1], to: [0, 1], tone: 'red' }],
            board: [
              { label: 'call', value: 'insert(7)', tone: 'green' },
              { label: 'gives', value: 'false', tone: 'red' },
            ],
          },
          {
            hint: 'getRandom(): 3 prizes, so roll a dice numbered 0 to 2. We pick 2: spot 2 holds 9.',
            pointers: [{ at: 2, label: 'dice', tone: 'purple' }],
            marks: [{ row: 0, from: 2, tone: 'purple', style: 'fill' }],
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
        'Now the tricky button. When a prize leaves, watch the [[green|last prize jump into the hole]]. In the notebook, the leaver’s line is crossed out and the jumper’s line is fixed.',
        'And the edge case: what if the prize leaving **is** the last one?',
      ],
      note: 'The shelf never has a gap, so every roll of the dice lands on a real prize.',
      scene: {
        kind: 'array',
        headline: 'The shelf holds 4, 7, 9',
        rows: [
          { label: 'shelf', values: [4, 7, 9] },
          { label: 'notebook', values: ['4→0', '7→1', '9→2'], showIndex: false },
        ],
        frames: [
          {
            hint: 'Where we left off: prizes 4, 7, 9, and a notebook line pointing to each one’s spot.',
            links: [
              { from: [1, 0], to: [0, 0], tone: 'blue' },
              { from: [1, 1], to: [0, 1], tone: 'blue' },
              { from: [1, 2], to: [0, 2], tone: 'blue' },
            ],
            board: [{ label: 'shelf', value: '3 prizes' }],
          },
          {
            hint: 'remove(4): 4 is in spot 0. The last prize, 9, jumps in. Cross out 4; 9’s line says 9→0.',
            values: [
              [9, 7, _],
              [_, '7→1', '9→0'],
            ],
            hops: [{ from: 2, to: 0, tone: 'green', label: 'jump' }],
            links: [{ from: [1, 2], to: [0, 0], tone: 'green' }],
            board: [
              { label: 'call', value: 'remove(4)', tone: 'orange' },
              { label: 'gives', value: 'true', tone: 'green' },
            ],
          },
          {
            hint: 'remove(5): the notebook has no line for 5. Nothing to take away.',
            board: [
              { label: 'call', value: 'remove(5)', tone: 'orange' },
              { label: 'gives', value: 'false', tone: 'red' },
            ],
          },
          {
            hint: 'getRandom(): 2 prizes now, so roll a dice numbered 0 to 1. We pick 1: spot 1 holds 7.',
            pointers: [{ at: 1, label: 'dice', tone: 'purple' }],
            marks: [{ row: 0, from: 1, tone: 'purple', style: 'fill' }],
            board: [
              { label: 'call', value: 'getRandom()', tone: 'purple' },
              { label: 'dice', value: 'rolls 1', tone: 'purple' },
              { label: 'gives', value: '7', tone: 'purple' },
            ],
          },
          {
            hint: 'remove(7): 7 sits in the last spot, so it “jumps” onto itself. Cross out 7’s line.',
            values: [
              [9, _, _],
              [_, _, '9→0'],
            ],
            board: [
              { label: 'call', value: 'remove(7)', tone: 'orange' },
              { label: 'gives', value: 'true', tone: 'green' },
              { label: 'shelf', value: '1 prize' },
            ],
            say: { text: 'removing the last prize works the same way', tone: 'green' },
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
        'Nine presses, nine answers. insert said false when the prize was already there. remove said false when it wasn’t.',
        'The lucky dip said 9, then 7, because those were the rolls we picked. Roll again and you may get a different prize, each one equally likely.',
      ],
      note: 'Answers: true, true, true, false, 9, true, false, 7, true.',
      scene: {
        kind: 'array',
        headline: 'Each press and its answer',
        showIndex: false,
        rows: [
          { label: 'press', values: ['+4', '+7', '+9', '+7', 'dice', '−4', '−5', 'dice', '−7'] },
          { label: 'answer', values: ['✓', '✓', '✓', '✗', 9, '✓', '✗', 7, '✓'] },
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
              { label: 'lucky dip', value: '9, then 7', tone: 'purple' },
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
        'The shelf is a Go slice, nums. The notebook is a map, idx, from a prize to its spot. Each coloured line is something you already drew.',
      ],
      note: 'rand.Intn(n) rolls a dice with spots 0 to n − 1.',
      scene: {
        kind: 'code',
        code: 'import "math/rand"\n\ntype RandomizedSet struct {\n\tnums []int\n\tidx  map[int]int\n}\n\nfunc Constructor() RandomizedSet { return RandomizedSet{idx: map[int]int{}} }\n\nfunc (s *RandomizedSet) Insert(val int) bool {\n\tif _, ok := s.idx[val]; ok {\n\t\treturn false\n\t}\n\ts.idx[val] = len(s.nums)\n\ts.nums = append(s.nums, val)\n\treturn true\n}\n\nfunc (s *RandomizedSet) Remove(val int) bool {\n\ti, ok := s.idx[val]\n\tif !ok {\n\t\treturn false\n\t}\n\tlast := s.nums[len(s.nums)-1]\n\ts.nums[i] = last\n\ts.idx[last] = i\n\ts.nums = s.nums[:len(s.nums)-1]\n\tdelete(s.idx, val)\n\treturn true\n}\n\nfunc (s *RandomizedSet) GetRandom() int { return s.nums[rand.Intn(len(s.nums))] }\n',
        notes: [
          {
            match: 'nums []int',
            note: 'the shelf: prizes in spots, no gaps',
            tone: 'teal',
            role: 'setup',
            why: 'A gap-free shelf lets the dice land on any spot 0 to n − 1 and always hit a prize.',
          },
          {
            match: 'idx  map[int]int',
            note: 'the notebook: prize → spot',
            tone: 'blue',
            role: 'setup',
            why: 'The shelf alone cannot find prize 4 quickly; the notebook says it is in spot 0.',
          },
          {
            match: 'func Constructor()',
            note: 'an empty shelf, an empty notebook',
            tone: 'purple',
            role: 'setup',
            why: 'The map must be made before we can write lines in it.',
          },
          {
            match: 'if _, ok := s.idx[val]; ok {',
            note: 'already on the shelf?',
            tone: 'red',
            role: 'guard',
            why: 'The second insert(7) finds 7’s line, so nothing is added.',
          },
          {
            match: 'return false',
            note: 'no copy added',
            tone: 'red',
            role: 'result',
            why: 'Each prize may be on the shelf only once.',
          },
          {
            match: 's.idx[val] = len(s.nums)',
            note: 'first empty spot = how many prizes',
            tone: 'green',
            role: 'store',
            why: 'With 2 prizes on the shelf, 9 goes in spot 2, so we write 9→2.',
          },
          {
            match: 's.nums = append(s.nums, val)',
            note: 'put it on the end of the shelf',
            tone: 'green',
            role: 'push',
            why: 'Adding at the end never leaves a gap and moves nobody.',
          },
          {
            match: 'return true',
            note: 'a new prize was added',
            tone: 'green',
            role: 'result',
            why: 'insert(4), insert(7), insert(9) all say true.',
          },
          {
            match: 'i, ok := s.idx[val]',
            note: 'notebook: which spot is it in?',
            tone: 'orange',
            role: 'lookup',
            why: 'remove(4) reads 4→0 without searching the shelf.',
          },
          {
            match: 'if !ok {',
            note: 'not in the notebook?',
            tone: 'red',
            role: 'guard',
            why: 'remove(5): 5 was never added, so there is nothing to take.',
          },
          {
            match: 'return false',
            note: 'nothing removed',
            tone: 'red',
            role: 'result',
            why: 'The shelf stays the same.',
          },
          {
            match: 'last := s.nums[len(s.nums)-1]',
            note: 'the last prize on the shelf',
            tone: 'green',
            role: 'lookup',
            why: 'Moving the last prize, 9, fills the hole with one move instead of sliding everyone.',
          },
          {
            match: 's.nums[i] = last',
            note: 'it jumps into the hole',
            tone: 'green',
            role: 'move',
            why: '9 lands in spot 0 where 4 was.',
          },
          {
            match: 's.idx[last] = i',
            note: 'fix the jumper’s notebook line',
            tone: 'green',
            role: 'store',
            why: '9 moved, so its line must now say 9→0 or later removes would break.',
          },
          {
            match: 's.nums = s.nums[:len(s.nums)-1]',
            note: 'the shelf gets one spot shorter',
            tone: 'orange',
            role: 'pop',
            why: 'The last spot is a copy now, so it is cut off.',
          },
          {
            match: 'delete(s.idx, val)',
            note: 'cross the prize out of the notebook',
            tone: 'orange',
            role: 'store',
            why: 'Done after fixing the jumper, so remove(7) when 7 is last still works.',
          },
          {
            match: 'return true',
            note: 'removed',
            tone: 'orange',
            role: 'result',
            why: 'remove(4) and remove(7) say true.',
          },
          {
            match: 'func (s *RandomizedSet) GetRandom()',
            note: 'roll the dice for a spot',
            tone: 'purple',
            role: 'lookup',
            why: 'No gaps means every prize has the same chance: with 3 prizes, rolling 2 gives 9.',
          },
        ],
        cost: {
          time: 'a notebook look-up + a move or two → O(1) on average',
          space: 'one spot + one notebook line per prize → O(n)',
        },
      },
    },
  ],
};

export default spec;
