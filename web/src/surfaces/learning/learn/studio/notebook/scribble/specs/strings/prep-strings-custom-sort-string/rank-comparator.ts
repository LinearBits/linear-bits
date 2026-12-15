import type { ArrayFrame, ScribbleSpec, SpecBoardChip } from '../../../spec/scribbleSpec';

/*
 * Example (same as the reference): order = "cba", s = "badcab" → "cbbaad".
 * Rank comparator sort, from the Go run:
 *   rank[i] = 3 + i first (a 3, b 4, c 5, d 6, e 7, f 8 … z 28),
 *   then the card: c → 0, b → 1, a → 2. Final a 2, b 1, c 0, d 6.
 *   tiles b a d c a b, ranks 1 2 6 0 2 1. sort.Slice on 6 items runs an insertion
 *   sort (the less() calls show it):
 *     spot 1 a(2) vs b(1): stays                              1 compare
 *     spot 2 d(6) vs a(2): stays                              1 compare
 *     spot 3 c(0) < d, < a, < b: slides to spot 0 → c b a d a b   3 compares, 3 swaps
 *     spot 4 a(2) < d; a vs a: stop → c b a a d b             2 compares, 1 swap
 *     spot 5 b(1) < d, < a, < a; b vs b: stop → c b b a a d   4 compares, 3 swaps
 *   → "cbbaad": 11 compares, 7 swaps.
 * Cost step, measured with the same Go on seeded random lowercase strings, order "cba":
 *   1,000 letters → 6,484 compares; 1,000,000 letters → 6,230,656 compares.
 */

const LETTERS = ['a', 'b', 'c', 'd', 'e', 'f'];

/** One insertion move: the tiles and ranks after it, the tile's landing spot, the sorted prefix. */
function insert(
  hint: string,
  tiles: string[],
  ranks: number[],
  at: number,
  sorted: number,
  board: SpecBoardChip[],
  extra: Partial<ArrayFrame> = {},
): ArrayFrame {
  return {
    hint,
    values: [tiles, ranks],
    pointers: [{ row: 0, at, label: 'tile', tone: 'purple' }],
    marks: [
      { row: 0, from: 0, to: sorted, tone: 'teal', style: 'bracket' },
      { row: 0, from: at, tone: 'purple', style: 'ring' },
    ],
    board,
    ...extra,
  };
}

const tally = (compares: number, swaps: number): SpecBoardChip[] => [
  { label: 'compares', value: String(compares), tone: 'orange' },
  { label: 'swaps', value: String(swaps), tone: 'blue' },
];

const spec: ScribbleSpec = {
  itemId: 'prep-strings-custom-sort-string',
  solution: {
    approachId: 'rank-comparator',
    label: 'Rank comparator sort',
    file: 'variants/rank-comparator.go',
  },
  title: 'Custom Sort String by rank',
  kicker: 'Give every letter a rank from the order card, then sort the tiles by rank',
  steps: [
    {
      id: 'story',
      label: 'The order card',
      title: 'Line the tiles up the card’s way',
      tone: 'teal',
      body: [
        'A game host holds up an **order card**: c first, then b, then a. You hold six tiles: b, a, d, c, a, b.',
        'Line them up so every [[pink|c]] comes before every [[blue|b]], and every b before every [[orange|a]]. The tile d is not on the card, so it may go anywhere.',
      ],
      note: 'Many lines are correct. Any one of them is a fine answer.',
      scene: {
        kind: 'story',
        headline: 'c before b before a',
        props: [
          { icon: 'scroll', label: 'Order card', sub: 'c, then b, then a', tone: 'purple' },
          { icon: 'letters', label: 'Your tiles', sub: 'b a d c a b', tone: 'orange', badge: '6' },
          { icon: 'flag', label: 'Line them up', sub: 'the card’s order', tone: 'green' },
        ],
        arrows: [
          { from: 0, to: 2, label: 'rules', tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'This time: give each letter a rank, then sort by rank.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Count and call, or sort by rank?',
      tone: 'pink',
      body: [
        'The main way [[blue|counts]] how many of each letter you hold, then calls them out in the card’s order. One pass, no comparing.',
        'This way does what the rule says out loud: give each letter a [[green|rank]], its spot on the card, then **sort** the tiles so smaller ranks come first. A sort compares pairs of tiles again and again, so it is slower than counting on long strings.',
      ],
      note: 'Same tiles, same rule, same answer here. Sorting is the easier idea to write; counting is the faster one.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to line the tiles up',
        cards: [
          {
            title: 'Count, then call',
            lines: ['tally each letter once', 'call out c’s, b’s, a’s', 'the main way'],
            value: 'O(n)',
            tone: 'blue',
            icon: 'scroll',
          },
          {
            title: 'Sort by rank',
            lines: ['rank: c 0, b 1, a 2', 'other letters rank after', 'sort the tiles by rank'],
            value: 'O(n log n)',
            tone: 'green',
            icon: 'chart',
            wins: true,
          },
        ],
        footer: 'n = tiles in s. Here we follow the rank sort.',
      },
    },
    {
      id: 'key-idea',
      label: 'The rank table',
      title: 'Turn the card into ranks',
      tone: 'orange',
      body: [
        'A rank is a number that says how far left a letter belongs. First every letter gets a rank **after** the card: 3 + its place in a to z (the card has 3 letters).',
        'Then the card overwrites its own letters: [[pink|c → 0]], [[blue|b → 1]], [[orange|a → 2]]. Card letters now come before everything else.',
      ],
      note: 'Only a to f are drawn. z gets 3 + 25 = 28. Letters off the card keep their a-to-z order among themselves.',
      scene: {
        kind: 'array',
        headline: 'Ranks for a to f, order card “cba”',
        showIndex: false,
        rows: [
          { label: 'letter', values: LETTERS },
          { label: 'rank', values: [3, 4, 5, 6, 7, 8] },
        ],
        frames: [
          {
            hint: 'Start: every letter gets 3 + its place: a 3, b 4, c 5, d 6, e 7, f 8.',
            marks: [{ row: 1, from: 0, to: 5, tone: 'faint', style: 'fill' }],
            board: [{ label: 'len(order)', value: '3' }],
          },
          {
            hint: 'Card spot 0 is c, so c’s rank becomes 0.',
            values: [LETTERS, [3, 4, 0, 6, 7, 8]],
            pointers: [{ row: 0, at: 2, label: 'card', tone: 'pink' }],
            marks: [{ row: 1, from: 2, tone: 'pink', style: 'fill' }],
            board: [{ label: 'card', value: 'c → 0', tone: 'pink' }],
          },
          {
            hint: 'Card spot 1 is b, so b’s rank becomes 1.',
            values: [LETTERS, [3, 1, 0, 6, 7, 8]],
            pointers: [{ row: 0, at: 1, label: 'card', tone: 'blue' }],
            marks: [
              { row: 1, from: 2, tone: 'pink', style: 'fill' },
              { row: 1, from: 1, tone: 'blue', style: 'fill' },
            ],
            board: [{ label: 'card', value: 'b → 1', tone: 'blue' }],
          },
          {
            hint: 'Card spot 2 is a, so a’s rank becomes 2. The card is done.',
            values: [LETTERS, [2, 1, 0, 6, 7, 8]],
            pointers: [{ row: 0, at: 0, label: 'card', tone: 'orange' }],
            marks: [
              { row: 1, from: 2, tone: 'pink', style: 'fill' },
              { row: 1, from: 1, tone: 'blue', style: 'fill' },
              { row: 1, from: 0, tone: 'orange', style: 'fill' },
            ],
            board: [{ label: 'card', value: 'a → 2', tone: 'orange' }],
          },
          {
            hint: 'Card letters rank 0, 1, 2. Every other letter ranks 6 or more, so it lands after them.',
            marks: [
              { row: 1, from: 0, to: 2, tone: 'green', style: 'ring' },
              { row: 1, from: 3, to: 5, tone: 'faint', style: 'ring' },
            ],
            board: [
              { label: 'on the card', value: '0, 1, 2', tone: 'green' },
              { label: 'off the card', value: 'd 6, e 7 …' },
            ],
            say: { text: 'smaller rank = further left', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Sort by rank',
      title: 'Slide each tile past bigger ranks',
      tone: 'green',
      body: [
        'Each tile carries its rank. For a handful of tiles, Go’s sort.Slice takes the tiles one at a time and [[purple|slides each one left]] past every tile with a **bigger** rank.',
        'The bracket is the part already in rank order. A tile stops when the rank before it is not bigger.',
      ],
      note: 'This slide-left way is an insertion sort. On long strings sort.Slice switches to a faster mix, but the rule is the same: smaller rank first.',
      scene: {
        kind: 'array',
        headline: 'Tiles b a d c a b, sorted by rank',
        rows: [
          { label: 'tiles', values: ['b', 'a', 'd', 'c', 'a', 'b'] },
          { label: 'rank', values: [1, 2, 6, 0, 2, 1], showIndex: false },
        ],
        frames: [
          {
            hint: 'Each tile gets its rank: b 1, a 2, d 6, c 0. Spot 0 alone is already in order.',
            marks: [{ row: 0, from: 0, tone: 'teal', style: 'bracket' }],
            board: tally(0, 0),
          },
          insert(
            'Tile a (rank 2) vs b (rank 1): 2 is not smaller, so a stays put.',
            ['b', 'a', 'd', 'c', 'a', 'b'],
            [1, 2, 6, 0, 2, 1],
            1,
            1,
            tally(1, 0),
          ),
          insert(
            'Tile d (rank 6) vs a (rank 2): not smaller, so d stays put.',
            ['b', 'a', 'd', 'c', 'a', 'b'],
            [1, 2, 6, 0, 2, 1],
            2,
            2,
            tally(2, 0),
          ),
          insert(
            'Tile c (rank 0) is smaller than d, a and b: it slides all the way to the front.',
            ['c', 'b', 'a', 'd', 'a', 'b'],
            [0, 1, 2, 6, 2, 1],
            0,
            3,
            tally(5, 3),
            { hops: [{ row: 0, from: 3, to: 0, tone: 'purple', label: '3 swaps' }] },
          ),
          insert(
            'Tile a (rank 2) passes d (6), then meets the other a (2): not smaller, so it stops.',
            ['c', 'b', 'a', 'a', 'd', 'b'],
            [0, 1, 2, 2, 6, 1],
            3,
            4,
            tally(7, 4),
            { hops: [{ row: 0, from: 4, to: 3, tone: 'purple' }] },
          ),
          insert(
            'Tile b (rank 1) passes d, a and a, then meets b (1): it stops at spot 2.',
            ['c', 'b', 'b', 'a', 'a', 'd'],
            [0, 1, 1, 2, 2, 6],
            2,
            5,
            tally(11, 7),
            { hops: [{ row: 0, from: 5, to: 2, tone: 'purple', label: '3 swaps' }] },
          ),
          {
            hint: 'Every tile is placed. The ranks read 0 1 1 2 2 6: they never go down.',
            marks: [
              { row: 0, from: 0, to: 5, tone: 'green', style: 'done' },
              { row: 1, from: 0, to: 5, tone: 'green', style: 'fill' },
            ],
            board: [...tally(11, 7), { label: 'result', value: 'cbbaad', tone: 'pink' }],
            say: { text: '6 tiles: 11 compares, 7 swaps', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'The line-up',
      tone: 'pink',
      body: [
        'The tiles come out as [[pink|c]], [[blue|b b]], [[orange|a a]], d. Every c is before every b, and every b is before every a.',
        'The code gives **cbbaad**, the same line the counting way gives. The d lands last because its rank, 6, is the biggest.',
      ],
      note: 'sort.Slice may swap two equal tiles, like the two a’s. They look the same, so the answer cannot change.',
      scene: {
        kind: 'array',
        headline: 'Sorted by rank: 0, 1, 1, 2, 2, 6',
        rows: [
          { label: 'result', values: ['c', 'b', 'b', 'a', 'a', 'd'] },
          { label: 'rank', values: [0, 1, 1, 2, 2, 6], showIndex: false },
        ],
        frames: [
          {
            hint: 'Card letters in card order first, then the leftover d.',
            marks: [
              { row: 0, from: 0, tone: 'pink', style: 'fill' },
              { row: 0, from: 1, to: 2, tone: 'blue', style: 'fill' },
              { row: 0, from: 3, to: 4, tone: 'orange', style: 'fill' },
              { row: 0, from: 5, tone: 'faint', style: 'ring' },
            ],
            board: [{ label: 'answer', value: 'cbbaad', tone: 'green' }],
            say: { text: 'c before b before a ✓', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'cost',
      label: 'How many compares',
      title: 'A sort keeps comparing',
      tone: 'red',
      body: [
        'Counting looks at each tile **once**. A sort compares pairs of tiles: in general about n × log n compares.',
        'Here s only ever holds the 26 letters, and Go’s sort is clever with equal tiles, so on random letters it settles near [[orange|6 compares per tile]]. Still several times the counting way’s one look.',
      ],
      note: 'Measured by running this Go code on random lowercase strings with the card “cba”.',
      scene: {
        kind: 'growth',
        headline: 'Compares sort.Slice made',
        rows: [
          { left: '6 tiles', right: '11 compares' },
          { left: '1,000 tiles', right: 'about 6,500' },
          { left: '1 million', right: 'about 6.2 million' },
        ],
        mood: 'worried',
        footer: 'Counting: one look per tile, so 6, 1,000 or 1 million.',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'rank is the rank table: two loops fill it, first everyone after the card, then the card letters. sort.Slice sorts a copy of the tiles, and the little compare function says which tile goes first.',
      ],
      note: "characters[left]-'a' turns a tile into its box in the rank table: a → 0, b → 1, c → 2 …",
      scene: {
        kind: 'code',
        code: "import \"sort\"\n\nfunc customSortString(order string, s string) string {\n\trank := [26]int{}\n\tfor index := range rank {\n\t\trank[index] = len(order) + index\n\t}\n\tfor index := 0; index < len(order); index++ {\n\t\trank[order[index]-'a'] = index\n\t}\n\tcharacters := []byte(s)\n\tsort.Slice(characters, func(left, right int) bool {\n\t\treturn rank[characters[left]-'a'] < rank[characters[right]-'a']\n\t})\n\treturn string(characters)\n}\n",
        notes: [
          {
            match: 'rank := [26]int{}',
            note: 'the rank table: one box per letter',
            tone: 'orange',
            role: 'setup',
            why: 'Every letter gets a number, and sorting by that number puts the tiles in the card’s order. 26 boxes, so it never grows.',
          },
          {
            match: 'for index := range rank',
            note: 'walk all 26 boxes',
            tone: 'purple',
            role: 'loop',
            why: 'Letters not on the card still need a rank, so every box is filled first, a through z.',
          },
          {
            match: 'rank[index] = len(order) + index',
            note: 'everyone starts after the card',
            tone: 'purple',
            role: 'store',
            why: 'Starting at 3 puts d (6) behind c, b, a (0, 1, 2), so off-card letters always land at the end.',
          },
          {
            match: 'for index := 0; index < len(order); index++',
            note: 'read the card left to right',
            tone: 'pink',
            role: 'loop',
            why: 'The card says who goes first: c, then b, then a. Each spot on it becomes a rank.',
          },
          {
            match: "rank[order[index]-'a'] = index",
            note: 'card letters: rank = spot on the card',
            tone: 'pink',
            role: 'store',
            why: 'Overwrites the default: c → 0, b → 1, a → 2. Now the rank alone tells the sort who is first.',
          },
          {
            match: 'characters := []byte(s)',
            note: 'a copy of the tiles to sort',
            tone: 'teal',
            role: 'setup',
            why: 'Go strings cannot change, so the tiles b a d c a b go into a byte slice the sort may shuffle.',
          },
          {
            match: 'sort.Slice(characters',
            note: 'sort the tiles…',
            tone: 'green',
            role: 'sort',
            why: 'A general sort does the work here: O(n log n) compares, where counting tiles per letter would need only O(n).',
          },
          {
            match: "return rank[characters[left]-'a'] < rank[characters[right]-'a']",
            note: '…smaller rank goes first',
            tone: 'green',
            role: 'compare',
            why: 'The sort never looks at letters, only ranks: c(0) beats b(1) beats a(2) beats d(6). 11 such questions on our tiles.',
          },
          {
            match: 'return string(characters)',
            note: 'the lined-up tiles',
            tone: 'pink',
            role: 'result',
            why: 'The sorted bytes become the answer string: cbbaad.',
          },
        ],
        cost: {
          time: 'rank table O(m), then a comparison sort O(n log n)',
          space: 'a copy of the n tiles to sort → O(n)',
        },
      },
    },
  ],
};

export default spec;
