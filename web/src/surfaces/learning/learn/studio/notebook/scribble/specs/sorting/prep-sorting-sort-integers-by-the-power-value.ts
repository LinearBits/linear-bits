import type { ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: lo = 2, hi = 6, k = 3 → 5. Traced on the Go reference (sort.Slice
 * on 5 items is an insertion sort; `pi, pj := power(nums[i]), power(nums[j])`
 * runs left to right). The asks, in order:
 *   less(1,0): power(3) walks 3 → 10 → 5 → 16 → 8 → 4 → 2 → 1 (7 hops), and
 *              writes 2:1, 4:2, 8:3, 16:4, 5:5, 10:6, 3:7 on the way back;
 *              power(2) is a notebook hit.
 *   less(2,1), less(1,0), less(3,2), less(2,1): 4, 3, 2, 5 all notebook hits.
 *   less(4,3): power(6) hops 6 → 3 (memo 7), writes 6:8. Then power(3) hit.
 *   Player 3 is asked 4 times; only the first ask hops.
 *   sorted by (hops, number): 2(1), 4(2), 5(5), 3(7), 6(8) → 3rd is 5.
 * Hops walked: one trail each from scratch 1 + 7 + 2 + 5 + 8 = 23; with the
 * notebook 7 + 1 = 8. (Python's sort asks 2, 3, 4, 5, 6 instead: also 8.)
 * Tie example: lo = 12, hi = 15, k = 2 → hops 9, 9, 17, 17 → 12, 13, 14, 15 → 13.
 */

const spec: ScribbleSpec = {
  itemId: 'prep-sorting-sort-integers-by-the-power-value',
  title: 'How Sort by Power Value works',
  kicker: 'A hopping game on numbered stones, two hop rules, and a notebook of answers',
  steps: [
    {
      id: 'story',
      label: 'The hopping game',
      title: 'Hop until you reach stone 1',
      tone: 'teal',
      body: [
        'A path of numbered stones leads home to stone **1**. On an [[blue|even]] stone you hop to half its number. On an [[orange|odd]] stone you hop to three times it, plus one.',
        'Five players start on stones 2, 3, 4, 5 and 6. Line them up by how many hops they need, fewest first. Who is **3rd** in line?',
      ],
      note: 'The number of hops home is called the stone’s **power**. If two players tie, the smaller number stands first.',
      scene: {
        kind: 'story',
        headline: 'Fewest hops home stands first',
        props: [
          {
            icon: 'person',
            label: 'Five players',
            sub: 'stones 2 to 6',
            tone: 'purple',
            badge: '5',
          },
          { icon: 'map', label: 'Two hop rules', sub: 'even ÷ 2, odd ×3+1', tone: 'blue' },
          { icon: 'house', label: 'Stone 1', sub: 'home: 0 hops', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'hop, hop…', tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'Then line them up and pick the 3rd one (k = 3).',
      },
    },
    {
      id: 'trail',
      label: 'Hop from 3',
      title: 'Player 3 hops home in 7',
      tone: 'blue',
      body: [
        'Follow player 3. Each arrow is one hop: [[orange|×3+1]] on an odd stone, [[blue|÷2]] on an even one.',
        'The trail climbs up to 16 before it falls back home. Counting the arrows gives the power of 3.',
      ],
      note: 'Nobody knows a shortcut for these trails. You have to hop them.',
      scene: {
        kind: 'array',
        headline: 'The trail of player 3',
        showIndex: false,
        rows: [{ label: 'stones', values: [3, 10, 5, 16, 8, 4, 2, 1] }],
        frames: [
          {
            hint: 'Start on stone 3. It is odd: 3 × 3 + 1 = 10.',
            pointers: [{ at: 0, label: 'start', tone: 'purple' }],
            hops: [{ from: 0, to: 1, tone: 'orange', label: '×3+1' }],
            board: [{ label: 'hops', value: '1' }],
          },
          {
            hint: '10 is even: half is 5. Then 5 is odd: 5 × 3 + 1 = 16.',
            hops: [
              { from: 0, to: 1, tone: 'orange', label: '×3+1' },
              { from: 1, to: 2, tone: 'blue', label: '÷2' },
              { from: 2, to: 3, tone: 'orange', label: '×3+1' },
            ],
            board: [{ label: 'hops', value: '3' }],
          },
          {
            hint: '16, 8, 4 and 2 are all even. Halve, halve, halve, halve. Home on stone 1!',
            hops: [
              { from: 0, to: 1, tone: 'orange', label: '×3+1' },
              { from: 1, to: 2, tone: 'blue', label: '÷2' },
              { from: 2, to: 3, tone: 'orange', label: '×3+1' },
              { from: 3, to: 4, tone: 'blue', label: '÷2' },
              { from: 4, to: 5, tone: 'blue', label: '÷2' },
              { from: 5, to: 6, tone: 'blue', label: '÷2' },
              { from: 6, to: 7, tone: 'blue', label: '÷2' },
            ],
            marks: [{ from: 7, tone: 'pink', style: 'ring' }],
            board: [{ label: 'hops', value: '7', tone: 'green' }],
            say: { text: 'seven arrows: the power of 3 is 7', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'repeat',
      label: 'The same trail again',
      title: 'Player 6 walks player 3’s trail',
      tone: 'orange',
      body: [
        'Now player 6. Stone 6 is even, so it hops to 3. From there it is the **exact** trail player 3 already walked!',
        'Hopping it all again is wasted work. With long trails and many players, the same stones come up over and over.',
      ],
      note: 'Player 6 needs one hop to reach 3, plus 3’s seven hops: 8 in all.',
      scene: {
        kind: 'array',
        headline: 'The trail of player 6',
        showIndex: false,
        rows: [{ label: 'stones', values: [6, 3, 10, 5, 16, 8, 4, 2, 1] }],
        frames: [
          {
            hint: 'Stone 6 is even: half is 3.',
            pointers: [{ at: 0, label: 'start', tone: 'purple' }],
            hops: [{ from: 0, to: 1, tone: 'blue', label: '÷2' }],
            board: [{ label: 'hops', value: '1' }],
          },
          {
            hint: 'From 3 on, every stone is one player 3 already stood on.',
            hops: [{ from: 0, to: 1, tone: 'blue', label: '÷2' }],
            marks: [{ from: 1, to: 8, tone: 'orange', style: 'bracket' }],
            board: [{ label: 'hops', value: '1 + 7 = 8' }],
            say: { text: 'seven hops we already counted once', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'two-ways',
      label: 'Keep a notebook',
      title: 'Hop it all, or write it down?',
      tone: 'purple',
      body: [
        'From scratch, the five players hop 1 + 7 + 2 + 5 + 8 = **23** times.',
        'Smarter: keep a [[purple|notebook]]. Every time you work out a stone’s hops, write it down. Before hopping from a stone, look it up first. This trick is called a **memo**.',
      ],
      note: 'Hops from a stone = 1 + hops from the stone it lands on. So the notebook fills up on the way back home.',
      scene: {
        kind: 'cards',
        headline: 'Hops needed for players 2 to 6',
        cards: [
          {
            title: 'From scratch',
            lines: ['every player hops', 'their whole trail', 'same stones, again'],
            value: '23 hops',
            tone: 'red',
            icon: 'stairs',
          },
          {
            title: 'With a notebook',
            lines: [
              'write down each stone',
              'look it up before hopping',
              'each stone worked out once',
            ],
            value: '8 hops',
            tone: 'green',
            icon: 'book',
            wins: true,
          },
        ],
        footer: 'Next: watch the notebook fill up.',
      },
    },
    {
      id: 'fill',
      label: 'Fill the notebook',
      title: 'Count back from home',
      tone: 'green',
      body: [
        'The sort’s very first question is: should player 3 stand before player 2? So it works out player **3** first, with an empty notebook.',
        'Player 3 hops all the way home to stone 1. Then it walks back, writing **1 more** hop on each stone.',
      ],
      note: '“16:4” in the notebook means: from stone 16, it takes 4 hops to get home.',
      scene: {
        kind: 'array',
        headline: 'Player 3 hops home, then counts back',
        showIndex: false,
        rows: [
          { label: 'stones', values: [3, 10, 5, 16, 8, 4, 2, 1] },
          { label: 'hops', values: ['?', '?', '?', '?', '?', '?', '?', 0] },
        ],
        frames: [
          {
            hint: 'Player 3 hops 3, 10, 5, 16, 8, 4, 2 and reaches stone 1. Home is 0 hops.',
            pointers: [{ at: 7, label: 'home', tone: 'pink' }],
            marks: [{ row: 1, from: 7, tone: 'pink', style: 'ring' }],
            board: [{ label: 'hops walked', value: '7' }],
          },
          {
            hint: 'Stone 2 is one hop before home. So 2 needs 1 + 0 = 1. Write 2:1.',
            values: [
              [3, 10, 5, 16, 8, 4, 2, 1],
              ['?', '?', '?', '?', '?', '?', 1, 0],
            ],
            marks: [{ row: 1, from: 6, tone: 'green', style: 'fill' }],
            hops: [{ row: 1, from: 7, to: 6, tone: 'green', label: '+1' }],
            strip: { label: 'notebook', items: ['2:1'] },
          },
          {
            hint: 'Stone 4 needs 1 + 1 = 2. Stone 8 needs 1 + 2 = 3. Write them both.',
            values: [
              [3, 10, 5, 16, 8, 4, 2, 1],
              ['?', '?', '?', '?', 3, 2, 1, 0],
            ],
            marks: [{ row: 1, from: 4, to: 5, tone: 'green', style: 'fill' }],
            hops: [
              { row: 1, from: 6, to: 5, tone: 'green', label: '+1' },
              { row: 1, from: 5, to: 4, tone: 'green', label: '+1' },
            ],
            strip: { label: 'notebook', items: ['2:1', '4:2', '8:3'] },
          },
          {
            hint: 'Stone 16 needs 1 + 3 = 4. Stone 5 needs 1 + 4 = 5. Write them both.',
            values: [
              [3, 10, 5, 16, 8, 4, 2, 1],
              ['?', '?', 5, 4, 3, 2, 1, 0],
            ],
            marks: [{ row: 1, from: 2, to: 3, tone: 'green', style: 'fill' }],
            hops: [
              { row: 1, from: 4, to: 3, tone: 'green', label: '+1' },
              { row: 1, from: 3, to: 2, tone: 'green', label: '+1' },
            ],
            strip: { label: 'notebook', items: ['2:1', '4:2', '8:3', '16:4', '5:5'] },
          },
          {
            hint: 'Stone 10 needs 1 + 5 = 6. Stone 3 needs 1 + 6 = 7. Player 3’s power is 7.',
            values: [
              [3, 10, 5, 16, 8, 4, 2, 1],
              [7, 6, 5, 4, 3, 2, 1, 0],
            ],
            marks: [
              { row: 1, from: 0, to: 1, tone: 'green', style: 'fill' },
              { row: 1, from: 2, to: 6, tone: 'green', style: 'done' },
            ],
            hops: [
              { row: 1, from: 2, to: 1, tone: 'green', label: '+1' },
              { row: 1, from: 1, to: 0, tone: 'green', label: '+1' },
            ],
            strip: {
              label: 'notebook',
              items: ['2:1', '4:2', '8:3', '16:4', '5:5', '10:6', '3:7'],
            },
            say: { text: 'seven new lines in the notebook', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'read',
      label: 'Read the notebook',
      title: 'Players 2, 4, 5 and 6 barely hop',
      tone: 'purple',
      body: [
        'Then the sort asks about players 2, 4 and 5. Each stone is already in the [[purple|notebook]]. Zero hops!',
        'Player 6 hops once, to stone 3. The notebook says 3:7, so 6 needs 1 + 7 = **8**.',
      ],
      note: 'Hops walked: 7 for player 3, 1 for player 6. That is 8, not 23. The sort asks about player 3 four times, but only the first ask hops.',
      scene: {
        kind: 'array',
        headline: 'Look it up before you hop',
        showIndex: false,
        rows: [
          { label: 'players', values: [2, 3, 4, 5, 6] },
          { label: 'hops', values: ['?', 7, '?', '?', '?'] },
        ],
        frames: [
          {
            hint: 'Player 3 is done. The notebook holds seven stones, and stone 2 is one of them.',
            marks: [{ row: 1, from: 1, tone: 'green', style: 'done' }],
            strip: {
              label: 'notebook',
              items: ['2:1', '4:2', '8:3', '16:4', '5:5', '10:6', '3:7'],
            },
            board: [{ label: 'hops walked', value: '7' }],
          },
          {
            hint: 'Player 2: the notebook says 2:1. One hop, read straight off the page.',
            values: [
              [2, 3, 4, 5, 6],
              [1, 7, '?', '?', '?'],
            ],
            pointers: [{ at: 0, label: 'look', tone: 'purple' }],
            marks: [{ row: 1, from: 0, tone: 'purple', style: 'fill' }],
            strip: {
              label: 'notebook',
              items: ['2:1', '4:2', '8:3', '16:4', '5:5', '10:6', '3:7'],
            },
            board: [{ label: 'hops walked', value: '7' }],
          },
          {
            hint: 'Player 4: the notebook says 4:2. Two hops, and nobody moved.',
            values: [
              [2, 3, 4, 5, 6],
              [1, 7, 2, '?', '?'],
            ],
            pointers: [{ at: 2, label: 'look', tone: 'purple' }],
            marks: [{ row: 1, from: 2, tone: 'purple', style: 'fill' }],
            strip: {
              label: 'notebook',
              items: ['2:1', '4:2', '8:3', '16:4', '5:5', '10:6', '3:7'],
            },
            board: [{ label: 'hops walked', value: '7' }],
          },
          {
            hint: 'Player 5: the notebook says 5:5. Five hops, also read off the page.',
            values: [
              [2, 3, 4, 5, 6],
              [1, 7, 2, 5, '?'],
            ],
            pointers: [{ at: 3, label: 'look', tone: 'purple' }],
            marks: [{ row: 1, from: 3, tone: 'purple', style: 'fill' }],
            strip: {
              label: 'notebook',
              items: ['2:1', '4:2', '8:3', '16:4', '5:5', '10:6', '3:7'],
            },
            board: [{ label: 'hops walked', value: '7' }],
          },
          {
            hint: 'Player 6 hops once to 3. The notebook says 3:7, so 6 needs 1 + 7 = 8. Write 6:8.',
            values: [
              [2, 3, 4, 5, 6],
              [1, 7, 2, 5, 8],
            ],
            pointers: [{ at: 4, label: 'hop', tone: 'blue' }],
            marks: [{ row: 1, from: 4, tone: 'green', style: 'fill' }],
            strip: {
              label: 'notebook',
              items: ['2:1', '4:2', '8:3', '16:4', '5:5', '10:6', '3:7', '6:8'],
            },
            board: [{ label: 'hops walked', value: '8', tone: 'green' }],
            say: { text: 'every player’s power, for only 8 hops', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'ties',
      label: 'When hops tie',
      title: 'Same hops? Smaller number first',
      tone: 'orange',
      body: [
        'Two players can need the same number of hops. Take players 12, 13, 14 and 15.',
        'Players 12 and 13 both need 9 hops. In a tie, the [[orange|smaller number]] stands first, so 12 goes before 13.',
      ],
      note: 'With k = 2 here, the answer would be 13.',
      scene: {
        kind: 'array',
        headline: 'Players 12 to 15',
        showIndex: false,
        rows: [
          { label: 'players', values: [12, 13, 14, 15] },
          { label: 'hops', values: [9, 9, 17, 17] },
        ],
        frames: [
          {
            hint: '12 and 13 tie on 9 hops. 14 and 15 tie on 17 hops.',
            marks: [
              { row: 1, from: 0, to: 1, tone: 'orange', style: 'bracket' },
              { row: 1, from: 2, to: 3, tone: 'orange', style: 'bracket' },
            ],
          },
          {
            hint: 'Smaller number first in each tie: the line is 12, 13, 14, 15. The 2nd is 13.',
            pointers: [{ at: 1, label: '2nd', tone: 'pink' }],
            marks: [
              { row: 0, from: 1, tone: 'pink', style: 'ring' },
              { row: 1, from: 0, to: 1, tone: 'orange', style: 'bracket' },
              { row: 1, from: 2, to: 3, tone: 'orange', style: 'bracket' },
            ],
            board: [{ label: 'k = 2', value: '13', tone: 'pink' }],
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Line up and pick the 3rd',
      tone: 'pink',
      body: [
        'Back to players 2 to 6. Sort them by hops, fewest first: 2 (1 hop), 4 (2), 5 (5), 3 (7), 6 (8).',
        'The 3rd player in line is **5**. That is the answer for k = 3.',
      ],
      note: 'Answer: 5.',
      scene: {
        kind: 'array',
        headline: 'Fewest hops first',
        showIndex: false,
        rows: [
          { label: 'players', values: [2, 3, 4, 5, 6] },
          { label: 'hops', values: [1, 7, 2, 5, 8] },
        ],
        frames: [
          {
            hint: 'Every player with their hops, in number order.',
          },
          {
            hint: 'Lined up by hops: 2, 4, 5, 3, 6. The 3rd one is player 5.',
            values: [
              [2, 4, 5, 3, 6],
              [1, 2, 5, 7, 8],
            ],
            fresh: true,
            pointers: [{ at: 2, label: '3rd', tone: 'pink' }],
            marks: [
              { row: 0, from: 2, tone: 'pink', style: 'ring' },
              { row: 1, from: 2, tone: 'pink', style: 'ring' },
            ],
            board: [{ label: 'k = 3', value: '5', tone: 'pink' }],
            say: { text: 'answer: 5 ✓', tone: 'green' },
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
        'memo is the notebook. power hops one stone and asks power again for where it lands, adding 1. sort.Slice lines the players up, and nums[k-1] picks the k-th. The sort asks power again and again; the notebook answers every repeat.',
      ],
      note: 'S = every stone on all the trails, n = the number of players. Each stone is worked out once; every later ask reads the notebook.',
      scene: {
        kind: 'code',
        code: 'import "sort"\n\nfunc getKth(lo int, hi int, k int) int {\n\tmemo := map[int]int{}\n\tvar power func(n int) int\n\tpower = func(n int) int {\n\t\tif n == 1 {\n\t\t\treturn 0\n\t\t}\n\t\tif v, ok := memo[n]; ok {\n\t\t\treturn v\n\t\t}\n\t\tvar res int\n\t\tif n%2 == 0 {\n\t\t\tres = 1 + power(n/2)\n\t\t} else {\n\t\t\tres = 1 + power(3*n+1)\n\t\t}\n\t\tmemo[n] = res\n\t\treturn res\n\t}\n\tnums := make([]int, hi-lo+1)\n\tfor i := lo; i <= hi; i++ {\n\t\tnums[i-lo] = i\n\t}\n\tsort.Slice(nums, func(i, j int) bool {\n\t\tpi, pj := power(nums[i]), power(nums[j])\n\t\tif pi == pj {\n\t\t\treturn nums[i] < nums[j]\n\t\t}\n\t\treturn pi < pj\n\t})\n\treturn nums[k-1]\n}\n',
        notes: [
          {
            match: 'memo := map[int]int{}',
            note: 'the notebook: stone → hops home',
            tone: 'purple',
            role: 'setup',
            why: 'Trails overlap a lot, so remembering each stone’s hops saves re-hopping.',
          },
          {
            match: 'var power func(n int) int',
            note: 'name the helper first',
            tone: 'blue',
            role: 'setup',
            why: 'Declared before it is filled in, so the function can call itself.',
          },
          {
            match: 'power = func(n int) int',
            note: 'hops home from stone n',
            tone: 'blue',
            role: 'setup',
            why: 'Hops from n = 1 + hops from the next stone.',
          },
          {
            match: 'if n == 1 {',
            note: 'stone 1 is home: 0 hops',
            tone: 'pink',
            role: 'guard',
            why: 'Every trail ends here, so the counting starts at 0.',
          },
          {
            match: 'return 0',
            note: 'home: no hops',
            tone: 'pink',
            role: 'result',
            why: 'The bottom of every trail.',
          },
          {
            match: 'memo[n]; ok',
            note: 'in the notebook? read it, no hopping',
            tone: 'purple',
            role: 'lookup',
            why: 'Players 2, 4 and 5 are already written down after player 3’s walk.',
          },
          {
            match: 'return v',
            note: 'reuse the answer',
            tone: 'purple',
            role: 'result',
            why: 'Zero hops needed.',
          },
          {
            match: 'var res int',
            note: 'hops from this stone',
            tone: 'blue',
            role: 'setup',
            why: 'Filled in by one of the two rules.',
          },
          {
            match: 'if n%2 == 0',
            note: 'even stone?',
            tone: 'blue',
            role: 'branch',
            why: 'The two hop rules depend on even or odd.',
          },
          {
            match: 'res = 1 + power(n/2)',
            note: 'even: hop to half, count 1 more',
            tone: 'blue',
            role: 'recurse',
            why: 'Player 6 hops to 3 and reads 3:7 → 8.',
          },
          {
            match: 'res = 1 + power(3*n+1)',
            note: 'odd: hop to 3n + 1, count 1 more',
            tone: 'orange',
            role: 'recurse',
            why: 'Player 3 climbs to 10, then on to 16 before falling home.',
          },
          {
            match: 'memo[n] = res',
            note: 'write it in the notebook',
            tone: 'green',
            role: 'store',
            why: 'Every stone on the way back gets written, so later players read them for free.',
          },
          {
            match: 'return res',
            note: 'hops from stone n',
            tone: 'blue',
            role: 'result',
            why: 'Hand the count back to the stone before.',
          },
          {
            match: 'nums := make',
            note: 'one spot per player',
            tone: 'teal',
            role: 'setup',
            why: 'hi − lo + 1 players: 2 to 6 is five.',
          },
          {
            match: 'for i := lo; i <= hi',
            note: 'every player from lo to hi',
            tone: 'teal',
            role: 'loop',
            why: 'Fill the line before sorting it.',
          },
          {
            match: 'nums[i-lo] = i',
            note: 'the players, lo up to hi',
            tone: 'teal',
            role: 'store',
            why: 'Slot 0 holds player 2.',
          },
          {
            match: 'sort.Slice(nums',
            note: 'line the players up',
            tone: 'teal',
            role: 'sort',
            why: 'The sort asks the hop counts as it compares, and the memo keeps each ask cheap.',
          },
          {
            match: 'pi, pj := power',
            note: 'hops for both players',
            tone: 'purple',
            role: 'recurse',
            why: 'The very first ask is player 3, which fills the notebook.',
          },
          {
            match: 'if pi == pj',
            note: 'same hops? smaller number first',
            tone: 'orange',
            role: 'compare',
            why: 'The tie rule makes the order fixed, like 12 before 13.',
          },
          {
            match: 'return nums[i] < nums[j]',
            note: 'smaller number stands first',
            tone: 'orange',
            role: 'result',
            why: 'Breaks the tie by the player’s own number.',
          },
          {
            match: 'return pi < pj',
            note: 'fewer hops stands first',
            tone: 'teal',
            role: 'result',
            why: 'Line: 2 (1), 4 (2), 5 (5), 3 (7), 6 (8).',
          },
          {
            match: 'return nums[k-1]',
            note: 'the k-th in line (k counts from 1)',
            tone: 'pink',
            role: 'result',
            why: 'k = 3 → slot 2 → player 5.',
          },
        ],
        cost: {
          time: 'each stone once, then a sort of n players → O(S + n log n)',
          space: 'the notebook holds every stone seen → O(S)',
        },
      },
    },
  ],
};

export default spec;
