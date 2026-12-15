import type { ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: lo = 2, hi = 6, k = 3 → 5 (the reference's). Trace from the Go variant
 * (memo starts {1: 0}; powers are worked out in value order 2, 3, 4, 5, 6):
 *   power(2): path [2], stops at 1 (memo 0) → write 2:1.
 *   power(3): path [3, 10, 5, 16, 8, 4], stops at 2 (memo 1) → write 4:2, 8:3,
 *             16:4, 5:5, 10:6, 3:7 (walking the path backwards).
 *   power(4): known (2), empty path.   power(5): known (5), empty path.
 *   power(6): path [6], stops at 3 (memo 7) → write 6:8.
 *   Hops walked: 1 + 6 + 0 + 0 + 1 = 8 (from scratch: 1 + 7 + 2 + 5 + 8 = 23).
 *   entries sorted by (power, value): 2(1), 4(2), 5(5), 3(7), 6(8) → entries[2] = 5.
 */

const trail3 = [3, 10, 5, 16, 8, 4, 2];
const notebook3 = ['1:0', '2:1', '4:2', '8:3', '16:4', '5:5', '10:6', '3:7'];

const spec: ScribbleSpec = {
  itemId: 'prep-sorting-sort-integers-by-the-power-value',
  solution: {
    approachId: 'iterative-path-cache',
    label: 'Iterative Collatz path cache',
    file: 'variants/iterative-path-cache.go',
  },
  title: 'Sort by Power with a path cache',
  kicker: 'Hop to a stone the notebook knows, then count back along the path',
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
        footer: 'k = 3. This time: keep a list of the stones you hop on.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Ask yourself, or keep a path list?',
      tone: 'pink',
      body: [
        'Both ways keep a [[purple|notebook]] (a memo) of stone → hops home, so no stone is worked out twice.',
        'The main way is **recursive**: power asks power about the next stone, and the notebook fills as the answers come back. This way is a plain **loop**: hop, writing each new stone on a [[blue|path]] list, until a known stone. Then fill the path backwards.',
      ],
      note: 'Same notebook, same speed: O(c + r log r) expected (c new stones, r players). The loop just never piles up calls, and works out each player once.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to fill the notebook',
        cards: [
          {
            title: 'Recursive memo',
            lines: ['power asks power again', 'fills on the way back', 'the sort asks every time'],
            value: 'recursion',
            tone: 'blue',
            icon: 'book',
          },
          {
            title: 'Path cache',
            lines: ['hop until a known stone', 'write the path in a list', 'fill it backwards'],
            value: 'a loop',
            tone: 'green',
            icon: 'scroll',
            wins: true,
          },
        ],
        footer: 'Here we follow the path cache.',
      },
    },
    {
      id: 'path',
      label: 'Hop and write',
      title: 'Write the path, then count back',
      tone: 'orange',
      body: [
        'The notebook starts with one line: **1:0**. Home is 0 hops from home.',
        'To find a player’s power: hop, writing every stone you leave on a [[blue|path]] list, until you land on a stone the notebook knows. Then walk the path **backwards**: each stone is 1 more hop than the one after it.',
      ],
      note: 'The players are worked out in order: 2, 3, 4, 5, 6. Each answer goes into a list before any sorting starts.',
      scene: {
        kind: 'array',
        headline: 'Player 2 finds its power',
        showIndex: false,
        rows: [
          { label: 'stones', values: [2, 1] },
          { label: 'hops', values: ['?', 0] },
        ],
        frames: [
          {
            hint: 'Player 2. The notebook knows only 1:0, and stone 2 is not in it.',
            pointers: [{ at: 0, label: 'start', tone: 'purple' }],
            strip: { label: 'notebook', items: ['1:0'] },
          },
          {
            hint: '2 goes on the path. It is even, so hop to 2 ÷ 2 = 1.',
            pointers: [{ at: 0, label: 'start', tone: 'purple' }],
            hops: [{ from: 0, to: 1, tone: 'blue', label: '÷2' }],
            strip: { label: 'path', items: ['2'] },
            board: [{ label: 'hops walked', value: '1' }],
          },
          {
            hint: 'Stone 1 is in the notebook: 0. Walk the path back: 2 gets 0 + 1 = 1. Write 2:1.',
            values: [
              [2, 1],
              [1, 0],
            ],
            marks: [
              { row: 1, from: 0, tone: 'green', style: 'fill' },
              { row: 1, from: 1, tone: 'pink', style: 'ring' },
            ],
            hops: [{ row: 1, from: 1, to: 0, tone: 'green', label: '+1' }],
            strip: { label: 'notebook', items: ['1:0', '2:1'] },
            board: [{ label: 'hops walked', value: '1' }],
            say: { text: 'power of 2 is 1', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'walk-3',
      label: 'Player 3 hops',
      title: 'Player 3 stops at a stone it knows',
      tone: 'blue',
      body: [
        'Player 3 is next. 3, 10, 5, 16, 8, 4: none of them is in the notebook, so each goes on the path.',
        'Then the trail lands on stone **2**, and the notebook already says 2:1. Stop hopping! Player 3 walked 6 hops, not 7.',
      ],
      note: 'The main way works out player 3 first (the sort asks about it first), so it hops all the way to 1. Here player 2 came first, and its line saves a hop.',
      scene: {
        kind: 'array',
        headline: 'The trail of player 3',
        showIndex: false,
        rows: [{ label: 'stones', values: trail3 }],
        frames: [
          {
            hint: 'Stone 3 is not in the notebook: write it on the path. Odd: 3 × 3 + 1 = 10.',
            pointers: [{ at: 0, label: 'start', tone: 'purple' }],
            hops: [{ from: 0, to: 1, tone: 'orange', label: '×3+1' }],
            strip: { label: 'path', items: ['3'] },
            board: [{ label: 'hops walked', value: '1' }],
          },
          {
            hint: '10 is not known either: on the path, hop to 5. 5 goes on the path, hop to 16.',
            pointers: [{ at: 0, label: 'start', tone: 'purple' }],
            hops: [
              { from: 0, to: 1, tone: 'orange', label: '×3+1' },
              { from: 1, to: 2, tone: 'blue', label: '÷2' },
              { from: 2, to: 3, tone: 'orange', label: '×3+1' },
            ],
            strip: { label: 'path', items: ['3', '10', '5'] },
            board: [{ label: 'hops walked', value: '3' }],
          },
          {
            hint: '16, 8 and 4 are new and even: each goes on the path, halve, halve, halve.',
            pointers: [{ at: 0, label: 'start', tone: 'purple' }],
            hops: [
              { from: 0, to: 1, tone: 'orange', label: '×3+1' },
              { from: 1, to: 2, tone: 'blue', label: '÷2' },
              { from: 2, to: 3, tone: 'orange', label: '×3+1' },
              { from: 3, to: 4, tone: 'blue', label: '÷2' },
              { from: 4, to: 5, tone: 'blue', label: '÷2' },
              { from: 5, to: 6, tone: 'blue', label: '÷2' },
            ],
            strip: { label: 'path', items: ['3', '10', '5', '16', '8', '4'] },
            board: [{ label: 'hops walked', value: '6' }],
          },
          {
            hint: 'Now on stone 2: the notebook says 2:1. Stop! Six stones on the path, six hops.',
            pointers: [{ at: 6, label: 'known', tone: 'pink' }],
            marks: [
              { from: 0, to: 5, tone: 'blue', style: 'bracket' },
              { from: 6, tone: 'pink', style: 'ring' },
            ],
            strip: { label: 'path', items: ['3', '10', '5', '16', '8', '4'] },
            board: [
              { label: 'notebook', value: '2:1', tone: 'pink' },
              { label: 'hops walked', value: '6' },
            ],
            say: { text: 'a known stone: stop hopping', tone: 'pink' },
          },
        ],
      },
    },
    {
      id: 'fill',
      label: 'Count back',
      title: 'Walk the path backwards',
      tone: 'green',
      body: [
        'steps starts at what the notebook knows: **1**, for stone 2. Now read the path from its end: 4, 8, 16, 5, 10, 3. Each stone adds 1 to steps and gets its own notebook line.',
      ],
      note: '“16:4” in the notebook means: from stone 16, it takes 4 hops to get home.',
      scene: {
        kind: 'array',
        headline: 'Player 3’s path, counted back',
        showIndex: false,
        rows: [
          { label: 'stones', values: trail3 },
          { label: 'hops', values: ['?', '?', '?', '?', '?', '?', 1] },
        ],
        frames: [
          {
            hint: 'Stone 2 is known: 1 hop. steps = 1.',
            marks: [{ row: 1, from: 6, tone: 'pink', style: 'ring' }],
            strip: { label: 'notebook', items: ['1:0', '2:1'] },
            board: [{ label: 'steps', value: '1' }],
          },
          {
            hint: 'Last on the path: 4. steps = 2. Write 4:2.',
            values: [trail3, ['?', '?', '?', '?', '?', 2, 1]],
            marks: [{ row: 1, from: 5, tone: 'green', style: 'fill' }],
            hops: [{ row: 1, from: 6, to: 5, tone: 'green', label: '+1' }],
            strip: { label: 'notebook', items: ['1:0', '2:1', '4:2'] },
            board: [{ label: 'steps', value: '2' }],
          },
          {
            hint: 'Then 8 (steps 3) and 16 (steps 4). Write 8:3 and 16:4.',
            values: [trail3, ['?', '?', '?', 4, 3, 2, 1]],
            marks: [{ row: 1, from: 3, to: 4, tone: 'green', style: 'fill' }],
            hops: [
              { row: 1, from: 5, to: 4, tone: 'green', label: '+1' },
              { row: 1, from: 4, to: 3, tone: 'green', label: '+1' },
            ],
            strip: { label: 'notebook', items: ['1:0', '2:1', '4:2', '8:3', '16:4'] },
            board: [{ label: 'steps', value: '4' }],
          },
          {
            hint: 'Then 5 (5), 10 (6) and 3 (7). The path is used up: player 3’s power is 7.',
            values: [trail3, [7, 6, 5, 4, 3, 2, 1]],
            marks: [
              { row: 1, from: 0, to: 2, tone: 'green', style: 'fill' },
              { row: 1, from: 3, to: 6, tone: 'green', style: 'done' },
            ],
            hops: [
              { row: 1, from: 3, to: 2, tone: 'green', label: '+1' },
              { row: 1, from: 2, to: 1, tone: 'green', label: '+1' },
              { row: 1, from: 1, to: 0, tone: 'green', label: '+1' },
            ],
            strip: { label: 'notebook', items: notebook3 },
            board: [{ label: 'steps', value: '7', tone: 'green' }],
            say: { text: 'six new lines, one per path stone', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'rest',
      label: 'Players 4, 5, 6',
      title: 'Players 4 and 5 are already known',
      tone: 'purple',
      body: [
        'Player 4: the notebook says 4:2 before a single hop. Player 5: 5:5. Their paths stay **empty**.',
        'Player 6 is new. It goes on the path and hops to 3, which the notebook knows: 3:7. Count back: 6 gets 7 + 1 = **8**.',
      ],
      note: 'Hops walked in all: 1 + 6 + 0 + 0 + 1 = 8. Hopping every trail from scratch would take 23.',
      scene: {
        kind: 'array',
        headline: 'Look it up before you hop',
        showIndex: false,
        rows: [
          { label: 'players', values: [2, 3, 4, 5, 6] },
          { label: 'power', values: [1, 7, '?', '?', '?'] },
        ],
        frames: [
          {
            hint: 'Players 2 and 3 are done: powers 1 and 7.',
            marks: [{ row: 1, from: 0, to: 1, tone: 'green', style: 'done' }],
            board: [{ label: 'hops walked', value: '7' }],
          },
          {
            hint: 'Player 4: already in the notebook (4:2). No hops, an empty path.',
            values: [
              [2, 3, 4, 5, 6],
              [1, 7, 2, '?', '?'],
            ],
            pointers: [{ at: 2, label: 'look', tone: 'purple' }],
            marks: [{ row: 1, from: 2, tone: 'purple', style: 'fill' }],
            board: [{ label: 'hops walked', value: '7' }],
          },
          {
            hint: 'Player 5: in the notebook too (5:5). No hops.',
            values: [
              [2, 3, 4, 5, 6],
              [1, 7, 2, 5, '?'],
            ],
            pointers: [{ at: 3, label: 'look', tone: 'purple' }],
            marks: [{ row: 1, from: 3, tone: 'purple', style: 'fill' }],
            board: [{ label: 'hops walked', value: '7' }],
          },
          {
            hint: 'Player 6 is new: path [6], one hop to 3 (known: 7). So 6 gets 7 + 1 = 8.',
            values: [
              [2, 3, 4, 5, 6],
              [1, 7, 2, 5, 8],
            ],
            pointers: [{ at: 4, label: 'hop', tone: 'blue' }],
            marks: [{ row: 1, from: 4, tone: 'green', style: 'fill' }],
            board: [
              { label: 'notebook', value: '+ 6:8', tone: 'green' },
              { label: 'hops walked', value: '8', tone: 'green' },
            ],
            say: { text: 'every power for only 8 hops', tone: 'green' },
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
        'Every player now has a power in the entries list. Sort it: fewest hops first, the smaller number first on a tie. 2 (1), 4 (2), 5 (5), 3 (7), 6 (8).',
        'The 3rd one is **5**: entries[k − 1] with k = 3.',
      ],
      note: 'Answer: 5. No ties here. With players 12 to 15, 12 and 13 tie on 9 hops, so 12 stands first.',
      scene: {
        kind: 'array',
        headline: 'Fewest hops first',
        showIndex: false,
        rows: [
          { label: 'players', values: [2, 3, 4, 5, 6] },
          { label: 'power', values: [1, 7, 2, 5, 8] },
        ],
        frames: [
          {
            hint: 'The entries list, in the order it was built: 2, 3, 4, 5, 6.',
          },
          {
            hint: 'Sorted by hops: 2, 4, 5, 3, 6. The 3rd one is player 5.',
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
        'memo is the notebook, seeded with 1:0. power hops in a plain loop, collecting path, then a second loop walks path backwards writing memo. entries holds every player’s power before sort.Slice lines them up.',
      ],
      note: 'c = stones newly written in the notebook, r = players. The map makes each lookup fast on average, so the time is “expected”.',
      scene: {
        kind: 'code',
        code: 'import "sort"\n\nfunc getKth(lo int, hi int, k int) int {\n\tmemo := map[int]int{1: 0}\n\tpower := func(start int) int {\n\t\tpath := make([]int, 0)\n\t\tcurrent := start\n\t\tfor {\n\t\t\tif _, known := memo[current]; known {\n\t\t\t\tbreak\n\t\t\t}\n\t\t\tpath = append(path, current)\n\t\t\tif current%2 == 0 {\n\t\t\t\tcurrent /= 2\n\t\t\t} else {\n\t\t\t\tcurrent = 3*current + 1\n\t\t\t}\n\t\t}\n\t\tsteps := memo[current]\n\t\tfor index := len(path) - 1; index >= 0; index-- {\n\t\t\tsteps++\n\t\t\tmemo[path[index]] = steps\n\t\t}\n\t\treturn memo[start]\n\t}\n\ttype entry struct {\n\t\tvalue int\n\t\tpower int\n\t}\n\tentries := make([]entry, 0, hi-lo+1)\n\tfor value := lo; value <= hi; value++ {\n\t\tentries = append(entries, entry{value: value, power: power(value)})\n\t}\n\tsort.Slice(entries, func(left, right int) bool {\n\t\tif entries[left].power == entries[right].power {\n\t\t\treturn entries[left].value < entries[right].value\n\t\t}\n\t\treturn entries[left].power < entries[right].power\n\t})\n\treturn entries[k-1].value\n}\n',
        notes: [
          {
            match: 'import "sort"',
            note: 'Go’s sorting helpers',
            tone: 'teal',
            role: 'setup',
            why: 'The players are lined up with sort.Slice once every power is known.',
          },
          {
            match: 'memo := map[int]int{1: 0}',
            note: 'the notebook, starting with 1:0',
            tone: 'purple',
            role: 'setup',
            why: 'Home is 0 hops from home; every other count is built on that first line.',
          },
          {
            match: 'power := func(start int) int',
            note: 'hops home from one stone',
            tone: 'purple',
            role: 'setup',
            why: 'A plain loop, not recursion: long trails cannot overflow the call stack.',
          },
          {
            match: 'path := make([]int, 0)',
            note: 'the stones hopped on this time',
            tone: 'blue',
            role: 'setup',
            why: 'The path list does the job the call stack does in the recursive way: it remembers stones to fill in.',
          },
          {
            match: 'current := start',
            note: 'begin on the player’s stone',
            tone: 'blue',
            role: 'setup',
            why: 'current moves along the trail; start is kept to read the answer at the end.',
          },
          {
            match: 'for {',
            note: 'hop until a known stone',
            tone: 'blue',
            role: 'loop',
            why: 'The trail length is unknown in advance, so the loop runs until the notebook can answer.',
          },
          {
            match: 'if _, known := memo[current]; known',
            note: 'a stone the notebook knows? stop',
            tone: 'purple',
            role: 'lookup',
            why: 'Player 3 stops on stone 2 because the notebook already says 2:1 — 6 hops, not 7.',
          },
          {
            match: 'break',
            note: 'stop hopping',
            tone: 'purple',
            role: 'guard',
            why: 'Everything from here home is already counted, so no more hops are needed.',
          },
          {
            match: 'path = append(path, current)',
            note: 'write the stone on the path',
            tone: 'blue',
            role: 'push',
            why: 'Each unknown stone is remembered so it can get its own notebook line on the way back.',
          },
          {
            match: 'if current%2 == 0',
            note: 'even stone?',
            tone: 'blue',
            role: 'compare',
            why: 'The hop rule depends on whether the stone’s number is even or odd.',
          },
          {
            match: 'current /= 2',
            note: 'even: hop to half',
            tone: 'blue',
            role: 'move',
            why: 'From stone 10 the even rule hops to 5.',
          },
          {
            match: 'current = 3*current + 1',
            note: 'odd: hop to 3n + 1',
            tone: 'orange',
            role: 'move',
            why: 'From stone 5 the odd rule hops to 16.',
          },
          {
            match: 'steps := memo[current]',
            note: 'start from the known count',
            tone: 'green',
            role: 'lookup',
            why: 'The trail ended on a stone the notebook knows, so counting starts from its hops.',
          },
          {
            match: 'index := len(path) - 1; index >= 0',
            note: 'walk the path backwards',
            tone: 'green',
            role: 'loop',
            why: 'The last stone on the path is closest to home, so its count is known first.',
          },
          {
            match: 'steps++',
            note: 'one hop further from home',
            tone: 'green',
            role: 'update',
            why: 'Each stone back along the path is exactly one more hop from home.',
          },
          {
            match: 'memo[path[index]] = steps',
            note: 'one more hop: write it down',
            tone: 'green',
            role: 'store',
            why: 'Writing every stone means 4 and 5 are already known before their turn: 8 hops walked instead of 23.',
          },
          {
            match: 'return memo[start]',
            note: 'the player’s power',
            tone: 'purple',
            role: 'result',
            why: 'Either the start was already known or the backward walk just wrote it.',
          },
          {
            match: 'entries := make([]entry, 0, hi-lo+1)',
            note: 'one entry per player',
            tone: 'teal',
            role: 'setup',
            why: 'Each player is stored with their power so the line-up never recomputes it.',
          },
          {
            match: 'for value := lo; value <= hi; value++',
            note: 'every player from lo to hi',
            tone: 'teal',
            role: 'loop',
            why: 'Going in value order lets earlier players fill the notebook for later ones.',
          },
          {
            match: 'entries = append(entries, entry{',
            note: 'each player’s power, worked out once',
            tone: 'teal',
            role: 'push',
            why: 'The power is computed here once, not again inside every comparison of the sort.',
          },
          {
            match: 'sort.Slice(entries, func(left, right int) bool {',
            note: 'line the players up',
            tone: 'teal',
            role: 'sort',
            why: 'Sorting by (power, value) gives the line 2, 4, 5, 3, 6.',
          },
          {
            match: 'if entries[left].power == entries[right].power',
            note: 'same hops? smaller number first',
            tone: 'orange',
            role: 'compare',
            why: 'Ties in hops are broken by the stone number, so the order is always the same.',
          },
          {
            match: 'return entries[left].value < entries[right].value',
            note: 'the smaller stone goes first',
            tone: 'orange',
            role: 'result',
            why: 'On a tie in hops, the player on the smaller stone stands first.',
          },
          {
            match: 'return entries[left].power < entries[right].power',
            note: 'fewer hops stands first',
            tone: 'teal',
            role: 'result',
            why: 'The line is ordered by power first: 2 (1 hop) leads, 6 (8 hops) is last.',
          },
          {
            match: 'return entries[k-1].value',
            note: 'the k-th in line (k counts from 1)',
            tone: 'pink',
            role: 'result',
            why: 'k = 3 counts from 1, so entries[2] is 5.',
          },
        ],
        cost: {
          time: 'each new stone once + sort r → O(c + r log r) expected',
          space: 'notebook of c stones + r entries → O(c + r)',
        },
      },
    },
  ],
};

export default spec;
