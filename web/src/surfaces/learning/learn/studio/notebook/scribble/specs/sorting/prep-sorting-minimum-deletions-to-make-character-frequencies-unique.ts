import type { ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: "aaabbbcc" → 2. Trace from the catalog solution:
 *   counts a 3, b 3, c 2; sorted, read from the back: 3, 3, 2.
 *   3 → free, used {3}. 3 → taken → 2 (dels 1), used {2, 3}.
 *   2 → taken → 1 (dels 2), used {1, 2, 3}.
 * Second walk: "ceabaacb" → 2: counts a 3, b 2, c 2, e 1.
 *   3 → used {3}. 2 → used {2, 3}. 2 → 1 (dels 1), used {1, 2, 3}.
 *   1 → 0 (dels 2): count 0 is never parked.
 * Ties (b and c both 2) are just two equal numbers after the sort; the
 * drawing lets the second one (c) step down.
 */

const spots = ['', '', '', ''];

const spec: ScribbleSpec = {
  itemId: 'prep-sorting-minimum-deletions-to-make-character-frequencies-unique',
  title: 'How Unique Letter Counts works',
  kicker: 'Letter tiles, numbered parking spots, and a bin for spare tiles',
  steps: [
    {
      id: 'story',
      label: 'Letter tiles',
      title: 'Every letter needs its own count',
      tone: 'teal',
      body: [
        'You have letter tiles: **a a a b b b c c**. That is three a tiles, three b tiles and two c tiles.',
        'The rule: no two letters may have the **same** number of tiles. You may throw tiles into the bin. What is the fewest tiles you must throw away?',
      ],
      note: 'A letter with no tiles left is out of the game. Many letters can have zero tiles, and that is fine.',
      scene: {
        kind: 'story',
        headline: 'Fewest tiles in the bin?',
        props: [
          { icon: 'letters', label: 'Tiles', sub: 'a a a b b b c c', tone: 'blue', badge: '8' },
          { icon: 'shelf', label: 'Counts', sub: 'a 3, b 3, c 2', tone: 'orange' },
          { icon: 'box', label: 'Bin', sub: 'thrown tiles', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'count', tone: 'faint', dashed: true },
          { from: 1, to: 2, label: 'too many?', tone: 'faint', dashed: true },
        ],
        footer: 'a and b both have 3. That is not allowed.',
      },
    },
    {
      id: 'every-choice',
      label: 'Try every choice?',
      title: 'Trying every set of tiles is slow',
      tone: 'pink',
      body: [
        'The first idea: try every set of tiles to throw away, and keep the smallest set that works.',
        'Eight tiles already give 256 sets. Every extra tile **doubles** that number.',
      ],
      note: 'A word with 40 tiles would need over a trillion tries.',
      scene: {
        kind: 'growth',
        headline: 'How many sets of tiles to throw?',
        rows: [
          { left: '8 tiles', right: '256 sets' },
          { left: '20 tiles', right: 'a million sets' },
          { left: '40 tiles', right: 'a trillion sets' },
        ],
        mood: 'worried',
        footer: 'We need to throw tiles away one at a time, with a plan.',
      },
    },
    {
      id: 'whole-letter',
      label: 'The big-bin trap',
      title: 'Don’t throw a whole letter away',
      tone: 'orange',
      body: [
        'a and b both have 3 tiles. The tempting fix: throw **all** of b away. That costs 3 tiles.',
        'Smarter: throw away **one** b. Now b has 2. But c also has 2, so throw one c too. That costs only 2 tiles.',
      ],
      note: 'Step down one tile at a time, and stop at the first free count.',
      scene: {
        kind: 'cards',
        headline: 'a and b both have 3. What now?',
        cards: [
          {
            title: 'Bin all of b',
            lines: ['b 3 → 0', 'a 3, c 2 left', 'three tiles thrown'],
            value: '3 tiles',
            tone: 'red',
            icon: 'box',
          },
          {
            title: 'Step down',
            lines: ['b 3 → 2, then c 2 → 1', 'a 3, b 2, c 1 left', 'two tiles thrown'],
            value: '2 tiles',
            tone: 'green',
            icon: 'letters',
            wins: true,
          },
        ],
        footer: 'Each count gets its own spot. Collisions step down.',
      },
    },
    {
      id: 'count-sort',
      label: 'Count and sort',
      title: 'Count the tiles, biggest first',
      tone: 'blue',
      body: [
        'First, count each letter’s tiles. Then **sort** the counts and read them biggest first.',
        'Think of numbered **parking spots**: a count of 3 wants spot 3. Big counts park first, so a bumped count only ever looks down for a free spot.',
      ],
      note: 'After sorting, the code keeps only the numbers. It no longer knows which letter owns which count.',
      scene: {
        kind: 'array',
        headline: 'Tiles become counts',
        rows: [
          { label: 'tiles', values: ['a', 'a', 'a', 'b', 'b', 'b', 'c', 'c'], showIndex: false },
          { label: 'counts', values: ['a×0', 'b×0', 'c×0'], showIndex: false },
        ],
        frames: [
          {
            hint: 'Eight tiles. Nothing counted yet.',
          },
          {
            hint: 'Three a tiles, three b tiles, two c tiles.',
            values: [
              ['a', 'a', 'a', 'b', 'b', 'b', 'c', 'c'],
              ['a×3', 'b×3', 'c×2'],
            ],
            marks: [
              { row: 0, from: 0, to: 2, tone: 'blue', style: 'bracket' },
              { row: 0, from: 3, to: 5, tone: 'orange', style: 'bracket' },
              { row: 0, from: 6, to: 7, tone: 'purple', style: 'bracket' },
            ],
          },
          {
            hint: 'Sorted, biggest first: 3, 3, 2. The code sees only these numbers, no letters.',
            values: [
              ['a', 'a', 'a', 'b', 'b', 'b', 'c', 'c'],
              [3, 3, 2],
            ],
            fresh: true,
            marks: [{ row: 1, from: 0, to: 1, tone: 'red', style: 'ring' }],
            say: { text: 'same count twice: one 3 must step down', tone: 'red' },
          },
        ],
      },
    },
    {
      id: 'park',
      label: 'Park the counts',
      title: 'Taken? Throw a tile, step down',
      tone: 'green',
      body: [
        'Take the counts biggest first. Each one tries the spot with its own number.',
        'If that spot is [[red|taken]], throw one tile into the bin. The count drops by one, so it tries the next spot down.',
        'The code only sees 3, 3, 2. Either 3 could step down: the bin gets one tile either way. We let **b** step down so we can follow it.',
      ],
      note: 'The bottom row is the parking spots. The number under each spot is the count that parks there.',
      scene: {
        kind: 'array',
        headline: 'Counts 3, 3, 2 looking for spots',
        rows: [
          { label: 'counts', values: ['a×3', 'b×3', 'c×2'], showIndex: false },
          { label: 'spots', values: spots, showIndex: true },
        ],
        frames: [
          {
            hint: 'All spots are free. The bin is empty.',
            board: [{ label: 'in the bin', value: '0 tiles' }],
          },
          {
            hint: 'a has 3. Spot 3 is free, so a parks there.',
            values: [
              ['a×3', 'b×3', 'c×2'],
              ['', '', '', 'a'],
            ],
            links: [{ from: [0, 0], to: [1, 3], tone: 'blue' }],
            marks: [{ row: 0, from: 0, tone: 'blue', style: 'fill' }],
            board: [{ label: 'in the bin', value: '0 tiles' }],
          },
          {
            hint: 'The other 3 (call it b) finds spot 3 taken. Bin one b: now 2. Spot 2 is free.',
            values: [
              ['a×3', 'b×2', 'c×2'],
              ['', '', 'b', 'a'],
            ],
            hops: [{ row: 1, from: 3, to: 2, tone: 'red', label: 'bin 1 b' }],
            marks: [{ row: 0, from: 1, tone: 'orange', style: 'fill' }],
            board: [{ label: 'in the bin', value: '1 tile', tone: 'red' }],
          },
          {
            hint: 'c has 2, but spot 2 is taken now. Bin one c: now 1. Spot 1 is free.',
            values: [
              ['a×3', 'b×2', 'c×1'],
              ['', 'c', 'b', 'a'],
            ],
            hops: [{ row: 1, from: 2, to: 1, tone: 'red', label: 'bin 1 c' }],
            marks: [{ row: 0, from: 2, tone: 'purple', style: 'fill' }],
            board: [{ label: 'in the bin', value: '2 tiles', tone: 'red' }],
          },
          {
            hint: 'Every letter has its own spot: 3, 2 and 1. Answer: 2 tiles.',
            marks: [{ row: 1, from: 1, to: 3, tone: 'green', style: 'done' }],
            board: [{ label: 'in the bin', value: '2 tiles', tone: 'green' }],
            say: { text: 'a 3, b 2, c 1: all different ✓', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'spot-zero',
      label: 'Down to zero',
      title: 'Down to 0: out of the game',
      tone: 'purple',
      body: [
        'New tiles: **c e a b a a c b**. Counts: a 3, b 2, c 2, e 1.',
        'b and c tie at 2, so one of them steps down. Again the code can’t tell them apart. We let c step down.',
        'Sometimes a count steps all the way down to [[red|0]]. That letter is out of the game. Spot 0 is never marked taken, so any number of letters may land there.',
      ],
      note: 'That is why the code only parks a count bigger than 0.',
      scene: {
        kind: 'array',
        headline: 'Counts 3, 2, 2, 1 looking for spots',
        rows: [
          { label: 'counts', values: ['a×3', 'b×2', 'c×2', 'e×1'], showIndex: false },
          { label: 'spots', values: spots, showIndex: true },
        ],
        frames: [
          {
            hint: 'Four letters, four counts. All spots are free.',
            board: [{ label: 'in the bin', value: '0 tiles' }],
          },
          {
            hint: 'a parks at 3. b parks at 2. Both spots were free.',
            values: [
              ['a×3', 'b×2', 'c×2', 'e×1'],
              ['', '', 'b', 'a'],
            ],
            links: [
              { from: [0, 0], to: [1, 3], tone: 'blue' },
              { from: [0, 1], to: [1, 2], tone: 'orange' },
            ],
            board: [{ label: 'in the bin', value: '0 tiles' }],
          },
          {
            hint: 'The second 2 (call it c) finds spot 2 taken. Bin one c, now 1. Spot 1 is free.',
            values: [
              ['a×3', 'b×2', 'c×1', 'e×1'],
              ['', 'c', 'b', 'a'],
            ],
            hops: [{ row: 1, from: 2, to: 1, tone: 'red', label: 'bin 1 c' }],
            marks: [{ row: 0, from: 2, tone: 'purple', style: 'fill' }],
            board: [{ label: 'in the bin', value: '1 tile', tone: 'red' }],
          },
          {
            hint: 'e has 1: taken. Bin one e, now 0. e is out of the game.',
            values: [
              ['a×3', 'b×2', 'c×1', 'e×0'],
              ['e', 'c', 'b', 'a'],
            ],
            hops: [{ row: 1, from: 1, to: 0, tone: 'red', label: 'bin 1 e' }],
            marks: [
              { row: 0, from: 3, tone: 'red', style: 'cross' },
              { row: 1, from: 0, tone: 'faint', style: 'fill' },
            ],
            board: [{ label: 'in the bin', value: '2 tiles', tone: 'red' }],
            say: { text: 'spot 0 = gone; it never blocks anyone', tone: 'faint' },
          },
          {
            hint: 'a 3, b 2, c 1, and e is gone. Answer: 2 tiles.',
            marks: [{ row: 1, from: 1, to: 3, tone: 'green', style: 'done' }],
            board: [{ label: 'in the bin', value: '2 tiles', tone: 'green' }],
            say: { text: 'counts 3, 2, 1: all different ✓', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Two tiles in the bin',
      tone: 'pink',
      body: [
        'For **a a a b b b c c**, throw away one b and one c. Left: a a a b b c.',
        'Now a has 3, b has 2 and c has 1. No two letters share a count.',
      ],
      note: 'Answer: 2.',
      scene: {
        kind: 'array',
        headline: 'What stays and what goes',
        showIndex: false,
        rows: [
          { label: 'kept', values: ['a', 'a', 'a', 'b', 'b', 'c'] },
          { label: 'bin', values: ['b', 'c'] },
        ],
        frames: [
          {
            hint: 'Kept: three a, two b, one c. In the bin: one b and one c.',
            marks: [
              { row: 0, from: 0, to: 2, tone: 'blue', style: 'bracket' },
              { row: 0, from: 3, to: 4, tone: 'orange', style: 'bracket' },
              { row: 0, from: 5, tone: 'purple', style: 'bracket' },
              { row: 1, from: 0, to: 1, tone: 'red', style: 'cross' },
            ],
            board: [
              { label: 'counts', value: '3, 2, 1', tone: 'green' },
              { label: 'in the bin', value: '2 tiles', tone: 'red' },
            ],
            say: { text: 'every letter has its own count ✓', tone: 'green' },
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
        'freq holds the 26 letter counts. sort.Ints puts them smallest first, so the loop walks from the back to meet the biggest first. used is the set of taken spots.',
      ],
      note: 'The sort forgets which letter owns which count. That is fine: the answer counts tiles, not which letter lost them.',
      scene: {
        kind: 'code',
        code: 'import "sort"\n\nfunc minDeletions(s string) int {\n\tvar freq [26]int\n\tfor i := 0; i < len(s); i++ {\n\t\tfreq[s[i]-\'a\']++\n\t}\n\tsort.Ints(freq[:])\n\tdels := 0\n\tused := make(map[int]bool)\n\tfor i := 25; i >= 0; i-- {\n\t\tfor freq[i] > 0 && used[freq[i]] {\n\t\t\tfreq[i]--\n\t\t\tdels++\n\t\t}\n\t\tif freq[i] > 0 {\n\t\t\tused[freq[i]] = true\n\t\t}\n\t}\n\treturn dels\n}\n',
        notes: [
          {
            match: 'var freq [26]int',
            note: 'one count for each of the 26 letters',
            tone: 'blue',
            role: 'setup',
            why: 'Only lowercase letters, so 26 counters are enough.',
          },
          {
            match: 'for i := 0; i < len(s)',
            note: 'read every tile',
            tone: 'blue',
            role: 'loop',
            why: 'One pass counts every letter.',
          },
          {
            match: "freq[s[i]-'a']++",
            note: 'one more tile for this letter',
            tone: 'blue',
            role: 'store',
            why: 'a → 3, b → 3, c → 2.',
          },
          {
            match: 'sort.Ints(freq[:])',
            note: 'line the counts up, smallest first',
            tone: 'purple',
            role: 'sort',
            why: 'Sorting lets big counts park first, so a bumped count only looks down.',
          },
          {
            match: 'dels := 0',
            note: 'tiles in the bin so far',
            tone: 'red',
            role: 'setup',
            why: 'Each step down costs one tile.',
          },
          {
            match: 'used := make',
            note: 'parking spots already taken',
            tone: 'green',
            role: 'setup',
            why: 'A spot number = a tile count some letter already has.',
          },
          {
            match: 'for i := 25; i >= 0',
            note: 'from the back: biggest count first',
            tone: 'purple',
            role: 'loop',
            why: 'Reading the sorted counts backwards visits 3, 3, 2, then zeros.',
          },
          {
            match: 'for freq[i] > 0 && used',
            note: 'spot taken? bin a tile, step down',
            tone: 'red',
            role: 'loop',
            why: 'A count can’t share a spot, so it drops until a free spot — or 0.',
          },
          {
            match: 'freq[i]--',
            note: 'one tile fewer',
            tone: 'red',
            role: 'update',
            why: 'The second 3 drops to 2, then the 2 drops to 1.',
          },
          {
            match: 'dels++',
            note: 'into the bin',
            tone: 'red',
            role: 'update',
            why: 'Two tiles binned in all.',
          },
          {
            match: 'if freq[i] > 0 {',
            note: 'park it; spot 0 is never taken',
            tone: 'green',
            role: 'compare',
            why: 'A letter at 0 is out of the game, and many letters can be out.',
          },
          {
            match: 'used[freq[i]] = true',
            note: 'mark the spot taken',
            tone: 'green',
            role: 'store',
            why: 'Spots 3, 2 and 1 end up taken.',
          },
          {
            match: 'return dels',
            note: 'fewest tiles thrown away',
            tone: 'pink',
            role: 'result',
            why: 'One b and one c: 2.',
          },
        ],
        cost: {
          time: 'count n tiles, sort 26 counts, ≤ n step-downs → O(n)',
          space: '26 counts and at most 26 spots → O(1)',
        },
      },
    },
  ],
};

export default spec;
