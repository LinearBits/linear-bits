import type { ArrayFrame, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: "aaabbbcc" → 2 (the reference's). Trace from the Go variant:
 *   counts sorted biggest first: 3, 3, 2, 0…; previous = len(s) + 1 = 9.
 *   3: 3 < 9 → keep 3 (dels 0), previous 3.   3: ≥ 3 → cap 2, keep 2 (dels 1), previous 2.
 *   2: ≥ 2 → cap 1, keep 1 (dels 2), previous 1.   0: break. Return 2.
 * Second walk "ceabaacb" (the reference's) → 2: counts 3, 2, 2, 1; previous 9.
 *   3 keep 3; 2 < 3 keep 2; 2 → cap 1 (dels 1); 1 → cap 0 (dels 2); 0: break.
 * Third walk "abc" → 2, added because it is the only small input that reaches the
 *   `allowed < 0` floor: counts 1, 1, 1; previous 4.
 *   1 keep 1; 1 → cap 0 (dels 1); 1 → cap −1 → floor 0 (dels 2); 0: break.
 */

type Chips = NonNullable<ArrayFrame['board']>;

const chips = (previous: number, deleted: number, done = false): Chips => [
  { label: 'previous', value: String(previous), tone: 'orange' },
  {
    label: 'in the bin',
    value: deleted === 1 ? '1 tile' : `${deleted} tiles`,
    tone: done ? 'green' : deleted > 0 ? 'red' : 'purple',
  },
];

const rowsOf = (counts: number[]) => [
  { label: 'count', values: counts },
  { label: 'at most', values: counts.map(() => '') },
  { label: 'kept', values: counts.map(() => '') },
];

const spec: ScribbleSpec = {
  itemId: 'prep-sorting-minimum-deletions-to-make-character-frequencies-unique',
  solution: {
    approachId: 'descending-frequency-cap',
    label: 'Descending frequency cap',
    file: 'variants/descending-frequency-cap.go',
  },
  title: 'Unique Counts by a falling cap',
  kicker: 'Letter tiles, counts sorted big to small, and a cap that keeps sliding down',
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
        footer: 'a and b both have 3. Each count must fit under the last.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Park and retry, or cap at once?',
      tone: 'pink',
      body: [
        'Both ways sort the counts **biggest first**. The main way then parks each count in a numbered spot: if the spot is taken, it loses one tile and tries the next spot down, one step at a time, with a set of taken spots.',
        'This way remembers just one number, previous: the last count it kept. Each next count may keep at most previous − 1 tiles, so it is [[green|cut straight to that cap]]. No set, no retry loop.',
      ],
      note: 'Both are O(n) for counting n tiles, and O(1) space: the alphabet has only 26 letters.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to make the counts differ',
        cards: [
          {
            title: 'Parking spots',
            lines: ['a set of taken counts', 'taken? bin a tile, retry', 'one step at a time'],
            value: 'O(n)',
            tone: 'blue',
            icon: 'shelf',
          },
          {
            title: 'Falling cap',
            lines: [
              'sort counts, biggest first',
              'keep < the last kept count',
              'cut to the cap at once',
            ],
            value: 'O(n)',
            tone: 'green',
            icon: 'stairs',
            wins: true,
          },
        ],
        footer: 'Here we follow the falling cap.',
      },
    },
    {
      id: 'staircase',
      label: 'A staircase',
      title: 'Kept counts must step down',
      tone: 'orange',
      body: [
        'Count the tiles: a 3, b 3, c 2. Sort the counts **biggest first**: 3, 3, 2. Draw each count as a bar.',
        'If every kept bar is **shorter** than the bar before it, no two letters can share a count. So each bar may keep at most one less than the bar before it: its [[orange|cap]].',
      ],
      note: 'Sorted biggest first, a bar only ever needs cutting, never growing. Good, because tiles can only be thrown away.',
      scene: {
        kind: 'array',
        headline: 'Counts as bars, biggest first',
        display: 'bars',
        showIndex: false,
        rows: [{ label: 'counts', values: [3, 3, 2] }],
        frames: [
          {
            hint: 'The counts, sorted biggest first: 3, 3, 2.',
          },
          {
            hint: 'The second bar is as tall as the first. Two equal counts: not allowed.',
            marks: [{ from: 0, to: 1, tone: 'red', style: 'ring' }],
            say: { text: 'a and b share 3', tone: 'red' },
          },
          {
            hint: 'Cut each bar to one below the bar before it: 3, 2, 1. That cuts 1 + 1 = 2 tiles.',
            values: [[3, 2, 1]],
            marks: [{ from: 0, to: 2, tone: 'green', style: 'done' }],
            say: { text: 'a staircase going down ✓', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'cap',
      label: 'Walk the counts',
      title: 'previous slides down the stairs',
      tone: 'green',
      body: [
        'previous is the last kept count. It starts at len(s) + 1 = **9**, taller than any count, so the first count always fits.',
        'For each count: if it is not below previous, cut it to previous − 1. The cut tiles go in the bin. Then previous becomes what was kept.',
      ],
      note: 'The counts after these are 0: letters that never appeared. The loop stops at the first 0.',
      scene: {
        kind: 'array',
        headline: 'Counts 3, 3, 2 under a falling cap',
        showIndex: false,
        rows: rowsOf([3, 3, 2]),
        frames: [
          {
            hint: 'previous starts at 9. Nothing kept yet, nothing in the bin.',
            board: chips(9, 0),
          },
          {
            hint: 'First count 3: at most 9 − 1 = 8 is allowed, so keep all 3. previous = 3.',
            values: [
              [3, 3, 2],
              [8, '', ''],
              [3, '', ''],
            ],
            marks: [{ row: 2, from: 0, tone: 'green', style: 'fill' }],
            board: chips(3, 0),
          },
          {
            hint: 'Next count 3 is not below previous 3. Cap 3 − 1 = 2: keep 2, bin 1.',
            values: [
              [3, 3, 2],
              [8, 2, ''],
              [3, 2, ''],
            ],
            marks: [
              { row: 0, from: 1, tone: 'red', style: 'ring' },
              { row: 2, from: 1, tone: 'green', style: 'fill' },
            ],
            board: chips(2, 1),
          },
          {
            hint: 'Count 2 is not below previous 2. Cap 1: keep 1, bin 1. previous = 1.',
            values: [
              [3, 3, 2],
              [8, 2, 1],
              [3, 2, 1],
            ],
            marks: [
              { row: 0, from: 2, tone: 'red', style: 'ring' },
              { row: 2, from: 2, tone: 'green', style: 'fill' },
            ],
            board: chips(1, 2),
          },
          {
            hint: 'The next count is 0: no more letters. Stop. 2 tiles in the bin.',
            marks: [{ row: 2, from: 0, to: 2, tone: 'green', style: 'done' }],
            board: chips(1, 2, true),
            say: { text: 'kept 3, 2, 1: all different ✓', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'zero',
      label: 'Down to zero',
      title: 'A cap of 0 bins a whole letter',
      tone: 'purple',
      body: [
        'New tiles: **c e a b a a c b**. Counts: a 3, b 2, c 2, e 1. Sorted biggest first: 3, 2, 2, 1.',
        'Sometimes the cap reaches [[red|0]]. Then every tile of that letter goes in the bin, and the letter is out of the game.',
      ],
      note: 'The sort keeps only numbers. Which of b and c gets cut does not matter: the bin gets one tile either way.',
      scene: {
        kind: 'array',
        headline: 'Counts 3, 2, 2, 1 under a falling cap',
        showIndex: false,
        rows: rowsOf([3, 2, 2, 1]),
        frames: [
          {
            hint: 'previous starts at 9 (8 tiles + 1).',
            board: chips(9, 0),
          },
          {
            hint: '3 is below 9: keep all 3. previous = 3.',
            values: [
              [3, 2, 2, 1],
              [8, '', '', ''],
              [3, '', '', ''],
            ],
            marks: [{ row: 2, from: 0, tone: 'green', style: 'fill' }],
            board: chips(3, 0),
          },
          {
            hint: '2 is below 3: keep both tiles, no cut needed. previous = 2.',
            values: [
              [3, 2, 2, 1],
              [8, 2, '', ''],
              [3, 2, '', ''],
            ],
            marks: [{ row: 2, from: 1, tone: 'green', style: 'fill' }],
            board: chips(2, 0),
          },
          {
            hint: 'The next 2 is not below 2. Cap 1: keep 1, bin 1. previous = 1.',
            values: [
              [3, 2, 2, 1],
              [8, 2, 1, ''],
              [3, 2, 1, ''],
            ],
            marks: [
              { row: 0, from: 2, tone: 'red', style: 'ring' },
              { row: 2, from: 2, tone: 'green', style: 'fill' },
            ],
            board: chips(1, 1),
          },
          {
            hint: 'Count 1 is not below 1. Cap 0: keep 0, bin 1. That letter is gone.',
            values: [
              [3, 2, 2, 1],
              [8, 2, 1, 0],
              [3, 2, 1, 0],
            ],
            marks: [
              { row: 0, from: 3, tone: 'red', style: 'ring' },
              { row: 2, from: 3, tone: 'red', style: 'cross' },
            ],
            board: chips(0, 2),
          },
          {
            hint: 'The next count is 0: stop. 2 tiles in the bin.',
            marks: [
              { row: 2, from: 0, to: 2, tone: 'green', style: 'done' },
              { row: 2, from: 3, tone: 'faint', style: 'cross' },
            ],
            board: chips(0, 2, true),
            say: { text: 'kept 3, 2, 1, and one letter is out ✓', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'floor',
      label: 'Never below 0',
      title: 'A cap can’t go below 0',
      tone: 'red',
      body: [
        'One more: tiles **a b c**, counts 1, 1, 1. The second 1 is capped to 0. Then the third has previous = 0, so its cap would be **−1**.',
        'A letter can’t keep −1 tiles! The code floors the cap at 0: every tile of that letter goes in the bin.',
      ],
      note: 'That is the line if allowed < 0. Without it, the code would bin 2 tiles of a letter that has only 1, and answer 3.',
      scene: {
        kind: 'array',
        headline: 'Counts 1, 1, 1 under a falling cap',
        showIndex: false,
        rows: rowsOf([1, 1, 1]),
        frames: [
          {
            hint: 'previous starts at 4 (3 tiles + 1).',
            board: chips(4, 0),
          },
          {
            hint: 'Count 1 is below 4: keep it. previous = 1.',
            values: [
              [1, 1, 1],
              [3, '', ''],
              [1, '', ''],
            ],
            marks: [{ row: 2, from: 0, tone: 'green', style: 'fill' }],
            board: chips(1, 0),
          },
          {
            hint: 'Count 1 is not below 1. Cap 0: keep 0, bin 1. previous = 0.',
            values: [
              [1, 1, 1],
              [3, 0, ''],
              [1, 0, ''],
            ],
            marks: [{ row: 2, from: 1, tone: 'red', style: 'cross' }],
            board: chips(0, 1),
          },
          {
            hint: 'Count 1 is not below 0. Cap 0 − 1 = −1? Floor it at 0: keep 0, bin 1.',
            values: [
              [1, 1, 1],
              [3, 0, '−1'],
              [1, 0, 0],
            ],
            marks: [
              { row: 1, from: 2, tone: 'red', style: 'ring' },
              { row: 2, from: 1, to: 2, tone: 'red', style: 'cross' },
            ],
            board: chips(0, 2, true),
            say: { text: 'answer 2: only one letter can keep a tile', tone: 'green' },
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
        'For **a a a b b b c c**, the caps cut one tile from a 3 and one from the 2. Say one b and one c. Left: a a a b b c.',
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
        'frequencies holds the 26 letter counts, sorted biggest first. previous is the last kept count, and allowed is the cap for this one. deletions adds up every cut.',
      ],
      note: 'The sort forgets which letter owns which count. That is fine: the answer counts tiles, not which letter lost them.',
      scene: {
        kind: 'code',
        code: 'import "sort"\n\nfunc minDeletions(s string) int {\n\tvar frequencies [26]int\n\tfor index := 0; index < len(s); index++ {\n\t\tfrequencies[s[index]-\'a\']++\n\t}\n\tsort.Sort(sort.Reverse(sort.IntSlice(frequencies[:])))\n\tdeletions := 0\n\tprevious := len(s) + 1\n\tfor _, frequency := range frequencies {\n\t\tif frequency == 0 {\n\t\t\tbreak\n\t\t}\n\t\tallowed := frequency\n\t\tif allowed >= previous {\n\t\t\tallowed = previous - 1\n\t\t}\n\t\tif allowed < 0 {\n\t\t\tallowed = 0\n\t\t}\n\t\tdeletions += frequency - allowed\n\t\tprevious = allowed\n\t}\n\treturn deletions\n}\n',
        notes: [
          {
            match: 'import "sort"',
            note: 'Go’s sorting helpers',
            tone: 'purple',
            role: 'setup',
            why: 'Both ways sort the counts biggest first; this way then needs only one number, not a set of taken spots.',
          },
          {
            match: 'var frequencies [26]int',
            note: 'one count for each of the 26 letters',
            tone: 'blue',
            role: 'setup',
            why: 'Only lowercase letters appear, so a fixed array of 26 boxes is enough — no map needed.',
          },
          {
            match: 'index := 0; index < len(s)',
            note: 'read every tile',
            tone: 'blue',
            role: 'loop',
            why: 'Every tile must be counted before any letter’s count can be capped.',
          },
          {
            match: "frequencies[s[index]-'a']++",
            note: 'one more tile for this letter',
            tone: 'blue',
            role: 'update',
            why: 'Subtracting the letter a turns a into box 0 and z into box 25.',
          },
          {
            match: 'sort.Sort(sort.Reverse(sort.IntSlice(frequencies[:])))',
            note: 'counts biggest first',
            tone: 'purple',
            role: 'sort',
            why: 'Biggest first means each count only has to fit under the one before it: 3, 3, 2.',
          },
          {
            match: 'deletions := 0',
            note: 'tiles in the bin so far',
            tone: 'red',
            role: 'setup',
            why: 'Every cut adds to this total, which is the answer.',
          },
          {
            match: 'previous := len(s) + 1',
            note: 'taller than any count: the first fits',
            tone: 'orange',
            role: 'setup',
            why: 'No letter can have more tiles than the whole word, so 9 never caps the first count.',
          },
          {
            match: 'for _, frequency := range frequencies',
            note: 'each count, biggest first',
            tone: 'green',
            role: 'loop',
            why: 'Walking down the sorted counts builds the staircase one bar at a time.',
          },
          {
            match: 'if frequency == 0',
            note: 'no more letters: stop',
            tone: 'teal',
            role: 'guard',
            why: 'Sorted biggest first, the zeros all sit at the end — letters that never showed up.',
          },
          {
            match: 'break',
            note: 'the rest are empty',
            tone: 'teal',
            role: 'guard',
            why: 'Zero counts need no cutting, so the walk can end here.',
          },
          {
            match: 'allowed := frequency',
            note: 'keep them all, if it fits',
            tone: 'green',
            role: 'setup',
            why: 'A count already below the last kept one loses nothing.',
          },
          {
            match: 'if allowed >= previous',
            note: 'not below the last kept count?',
            tone: 'orange',
            role: 'compare',
            why: 'A count equal to or above the last kept one would share a count or break the staircase.',
          },
          {
            match: 'allowed = previous - 1',
            note: 'cap: one below the last',
            tone: 'orange',
            role: 'update',
            why: 'One jump straight to the cap replaces the main way’s step-by-step retries: the second 3 becomes 2.',
          },
          {
            match: 'if allowed < 0',
            note: 'the cap never goes below 0',
            tone: 'red',
            role: 'guard',
            why: 'With "abc" the third 1 would be capped to −1, which is not a real tile count.',
          },
          {
            match: 'allowed = 0',
            note: 'floor at 0: bin the whole letter',
            tone: 'red',
            role: 'update',
            why: 'Keeping 0 tiles means every tile of this letter goes in the bin.',
          },
          {
            match: 'deletions += frequency - allowed',
            note: 'the cut tiles go in the bin',
            tone: 'red',
            role: 'update',
            why: 'The tiles above the cap are thrown away: one from the second 3, one from the 2.',
          },
          {
            match: 'previous = allowed',
            note: 'the next cap starts here',
            tone: 'green',
            role: 'update',
            why: 'Only the last kept count matters for the next bar, so one number replaces a whole set.',
          },
          {
            match: 'return deletions',
            note: 'tiles thrown away: 2',
            tone: 'pink',
            role: 'result',
            why: 'Each count was cut as little as possible, so this is the fewest tiles to bin.',
          },
        ],
        cost: {
          time: 'count n tiles, sort 26 counts → O(n)',
          space: '26 counts and two numbers → O(1)',
        },
      },
    },
  ],
};

export default spec;
