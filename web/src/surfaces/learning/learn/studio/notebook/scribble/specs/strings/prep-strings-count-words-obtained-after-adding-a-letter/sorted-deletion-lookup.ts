import type { ArrayFrame, ScribbleSpec, SpecBoardChip } from '../../../spec/scribbleSpec';

/*
 * Example (same as the reference): startWords = ["ant", "act", "tack"],
 * targetWords = ["tack", "act", "acti"] → 2.
 * Sorted deletion lookup, from the Go run:
 *   bag (sorted start words) = {ant, act, ackt}
 *   tack → ackt: pull 0 (a) → ckt ✗, pull 1 (c) → akt ✗, pull 2 (k) → act ✓ → count 1 (break)
 *   act  → act:  pull 0 (a) → ct ✗,  pull 1 (c) → at ✗,  pull 2 (t) → ac ✗ → count stays 1
 *   acti → acit: pull 0 (a) → cit ✗, pull 1 (c) → ait ✗, pull 2 (i) → act ✓ → count 2
 */

const BAG = { label: 'bag', items: ['ant', 'act', 'ackt'] };

type Marks = NonNullable<ArrayFrame['marks']>;

/** Pull the tile at `at` out of the sorted row (row 1): crossed out, a pointer on it. */
function pull(
  hint: string,
  at: number,
  letter: string,
  left: string,
  hit: boolean,
  board: SpecBoardChip[],
  extra: Partial<ArrayFrame> = {},
): ArrayFrame {
  const marks: Marks = [{ row: 1, from: at, tone: 'red', style: 'cross' }];
  return {
    hint,
    pointers: [{ row: 1, at, label: 'pull', tone: 'red' }],
    marks,
    strip: BAG,
    board: [
      { label: 'pull out', value: letter, tone: 'red' },
      { label: 'left', value: left, tone: hit ? 'green' : 'purple' },
      ...board,
    ],
    ...extra,
  };
}

const no: SpecBoardChip = { label: 'in bag?', value: 'no' };

const spec: ScribbleSpec = {
  itemId: 'prep-strings-count-words-obtained-after-adding-a-letter',
  solution: {
    approachId: 'sorted-deletion-lookup',
    label: 'Sorted deletion lookup',
    file: 'variants/sorted-deletion-lookup.go',
  },
  title: 'Words After a Letter, by sorted tiles',
  kicker: 'Sort every word’s tiles, pull one tile out of a target, and look in the bag',
  steps: [
    {
      id: 'story',
      label: 'The tile game',
      title: 'Add one tile, then shuffle',
      tone: 'teal',
      body: [
        'In a tile game you own three words: **ant**, **act** and **tack**. A move is: pick one word, add [[pink|one new tile]] it does not have yet, then shuffle the tiles any way you like.',
        'Three target words are on the board: tack, act, acti. How many of them can you make with **one** move?',
      ],
      note: 'No word ever uses the same letter twice. So a tile pulled out of a target is never still in the rest.',
      scene: {
        kind: 'story',
        headline: 'Which targets are one move away?',
        props: [
          { icon: 'cards', label: 'Your words', sub: 'ant act tack', tone: 'blue' },
          { icon: 'gift', label: 'One new tile', sub: 'then shuffle', tone: 'pink' },
          { icon: 'letters', label: 'Target words', sub: 'tack act acti', tone: 'orange' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'This time: sort each word’s tiles, then pull one out.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Light switches, or sorted tiles?',
      tone: 'pink',
      body: [
        'Both ways turn the problem around: take a target, [[green|remove one tile]], and ask “do I own the rest?”',
        'The main way turns each word into a row of 26 [[blue|light switches]], one number. This way writes each word with its [[orange|tiles sorted a to z]], so any shuffle of the same tiles is spelled the same.',
      ],
      note: 'Sorting costs a little extra, and each try builds a new short word. The switches flip one bit instead. Same answer, a bit more work.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to make shuffles look alike',
        cards: [
          {
            title: 'Light switches',
            lines: ['word → 26 on/off switches', 'flip one off, ask the bag', 'the main way'],
            value: 'O(S + T)',
            tone: 'blue',
            icon: 'bulb',
          },
          {
            title: 'Sorted tiles',
            lines: [
              'sort each word’s tiles',
              'pull out one tile at a time',
              'is the rest in the bag?',
            ],
            value: 'O(T · L)',
            tone: 'green',
            icon: 'letters',
            wins: true,
          },
        ],
        footer: 'S, T: letters in all start / target words. L: longest word.',
      },
    },
    {
      id: 'key-idea',
      label: 'Sorted spelling',
      title: 'Sort the tiles: shuffles look alike',
      tone: 'orange',
      body: [
        'Shuffling is free, so only **which** tiles a word has matters, never their order. Line every word’s tiles up from a to z and every shuffle gets the same spelling.',
        'Do that to your three words and put the results in a [[blue|bag]] (a set). Asking “is this in the bag?” is instant.',
      ],
      note: 'tack, kcat and tcak all sort to ackt. One spelling for every shuffle.',
      scene: {
        kind: 'array',
        headline: 'Your words, tiles sorted a to z',
        showIndex: false,
        rows: [
          { label: 'word', values: ['ant', 'act', 'tack'] },
          { label: 'sorted', values: ['', '', ''] },
        ],
        frames: [
          {
            hint: 'Your three start words, tiles in the order they came.',
            marks: [{ row: 0, from: 0, to: 2, tone: 'blue', style: 'ring' }],
          },
          {
            hint: 'Sort each one: ant and act are already in order. tack becomes ackt.',
            values: [
              ['ant', 'act', 'tack'],
              ['ant', 'act', 'ackt'],
            ],
            links: [
              { from: [0, 0], to: [1, 0], tone: 'orange' },
              { from: [0, 1], to: [1, 1], tone: 'orange' },
              { from: [0, 2], to: [1, 2], tone: 'orange', label: 'sort' },
            ],
            marks: [{ row: 1, from: 2, tone: 'orange', style: 'ring' }],
          },
          {
            hint: 'The three sorted spellings go into the bag.',
            marks: [{ row: 1, from: 0, to: 2, tone: 'blue', style: 'fill' }],
            strip: BAG,
            board: [{ label: 'in the bag', value: '3 words', tone: 'blue' }],
            say: { text: 'sorted spelling = the same for every shuffle', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'tack',
      label: 'Target tack',
      title: 'Pull out one tile at a time',
      tone: 'green',
      body: [
        'Take target **tack** and sort its tiles too: a c k t. Now pull out one tile, glue the rest together, and look in the bag.',
        'Try the spots in order, 0, 1, 2… and stop at the first hit. If the rest is in the bag, that word plus the pulled tile makes tack.',
      ],
      note: 'tack itself is in your bag too, but that does not count: a move must add a tile. The code only ever looks up words one tile shorter.',
      scene: {
        kind: 'array',
        headline: 'Target tack, tiles sorted',
        rows: [
          { label: 'target', values: ['t', 'a', 'c', 'k'], showIndex: false },
          { label: 'sorted', values: ['a', 'c', 'k', 't'] },
        ],
        frames: [
          {
            hint: 'Target tack, sorted a to z: a c k t.',
            links: [{ from: [0, 0], to: [1, 3], tone: 'orange', label: 'sort' }],
            strip: BAG,
            board: [
              { label: 'target', value: 'tack → ackt', tone: 'orange' },
              { label: 'count', value: '0' },
            ],
          },
          pull('Pull out spot 0, a: c k t is left. No ckt in the bag.', 0, 'a', 'ckt', false, [no]),
          pull('Pull out spot 1, c: a k t is left. No akt in the bag.', 1, 'c', 'akt', false, [no]),
          pull(
            'Pull out spot 2, k: a c t is left. act is in the bag! act + k = tack. Count 1.',
            2,
            'k',
            'act',
            true,
            [{ label: 'count', value: '1', tone: 'green' }],
            {
              marks: [
                { row: 1, from: 2, tone: 'red', style: 'cross' },
                { row: 1, from: 0, to: 1, tone: 'green', style: 'fill' },
                { row: 1, from: 3, tone: 'green', style: 'fill' },
              ],
              say: { text: 'found one: spot 3 is never tried', tone: 'green' },
            },
          ),
        ],
      },
    },
    {
      id: 'act',
      label: 'Target act',
      title: 'Target act: three misses',
      tone: 'purple',
      body: [
        'Target **act** is already sorted: a c t. Pull out any tile and only two are left.',
        'But every word in your bag has at least three tiles, so nothing two tiles long can be in it. Three misses: act cannot be made.',
      ],
      note: 'act is in your bag, but you cannot make act from it: you would have to add a tile.',
      scene: {
        kind: 'array',
        headline: 'Target act, tiles sorted',
        rows: [
          { label: 'target', values: ['a', 'c', 't'], showIndex: false },
          { label: 'sorted', values: ['a', 'c', 't'] },
        ],
        frames: [
          {
            hint: 'Target act: sorting changes nothing, a c t.',
            strip: BAG,
            board: [
              { label: 'target', value: 'act → act', tone: 'orange' },
              { label: 'count', value: '1' },
            ],
          },
          pull('Pull out spot 0, a: c t is left. Not in the bag.', 0, 'a', 'ct', false, [no]),
          pull('Pull out spot 1, c: a t is left. Not in the bag.', 1, 'c', 'at', false, [no]),
          pull(
            'Pull out spot 2, t: a c is left. Not in the bag. No more spots: count stays 1.',
            2,
            't',
            'ac',
            false,
            [{ label: 'count', value: '1' }],
            {
              marks: [
                { row: 1, from: 2, tone: 'red', style: 'cross' },
                { row: 0, from: 0, to: 2, tone: 'faint', style: 'cross' },
              ],
              say: { text: 'act: no hit', tone: 'faint' },
            },
          ),
        ],
      },
    },
    {
      id: 'acti',
      label: 'Target acti',
      title: 'Target acti: sorting moves the i',
      tone: 'blue',
      body: [
        'Target **acti** sorts to [[orange|a c i t]]: the i jumps in front of the t.',
        'Pulling out a or c misses. Pulling out spot 2, the [[green|i]], leaves a c t again: act + i = acti.',
      ],
      note: 'Spot 2 is now the i, not the t. The tiles are tried in sorted order, not the target’s own order.',
      scene: {
        kind: 'array',
        headline: 'Target acti, tiles sorted',
        rows: [
          { label: 'target', values: ['a', 'c', 't', 'i'], showIndex: false },
          { label: 'sorted', values: ['a', 'c', 'i', 't'] },
        ],
        frames: [
          {
            hint: 'Target acti, sorted a to z: a c i t. The i and the t swap places.',
            links: [
              { from: [0, 3], to: [1, 2], tone: 'orange' },
              { from: [0, 2], to: [1, 3], tone: 'orange' },
            ],
            strip: BAG,
            board: [
              { label: 'target', value: 'acti → acit', tone: 'orange' },
              { label: 'count', value: '1' },
            ],
          },
          pull('Pull out spot 0, a: c i t is left. Not in the bag.', 0, 'a', 'cit', false, [no]),
          pull('Pull out spot 1, c: a i t is left. Not in the bag.', 1, 'c', 'ait', false, [no]),
          pull(
            'Pull out spot 2, i: a c t is left. act is in the bag! act + i = acti. Count 2.',
            2,
            'i',
            'act',
            true,
            [{ label: 'count', value: '2', tone: 'green' }],
            {
              marks: [
                { row: 1, from: 2, tone: 'red', style: 'cross' },
                { row: 1, from: 0, to: 1, tone: 'green', style: 'fill' },
                { row: 1, from: 3, tone: 'green', style: 'fill' },
              ],
              say: { text: 'found the second one', tone: 'green' },
            },
          ),
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Two targets are one move away',
      tone: 'pink',
      body: [
        '**tack** comes from act plus a k. **acti** comes from act plus an i. **act** cannot be made: every word you own already has at least three tiles.',
        'So the answer is [[green|2]] — the same as the switches give.',
      ],
      note: 'Answer: 2. Nine looks in the bag in all: three tries for each target.',
      scene: {
        kind: 'array',
        headline: 'Which word, plus which tile?',
        showIndex: false,
        rows: [
          { label: 'target', values: ['tack', 'act', 'acti'] },
          { label: 'sorted', values: ['ackt', 'act', 'acit'] },
          { label: 'from', values: ['act', '—', 'act'] },
        ],
        frames: [
          {
            hint: 'tack = act + k. acti = act + i. act has no word one tile smaller.',
            marks: [
              { row: 0, from: 0, tone: 'green', style: 'done' },
              { row: 0, from: 1, tone: 'faint', style: 'cross' },
              { row: 0, from: 2, tone: 'green', style: 'done' },
            ],
            board: [{ label: 'answer', value: '2', tone: 'green' }],
            say: { text: 'one move each: add a tile, shuffle ✓', tone: 'green' },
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
        'normalize sorts a word’s tiles. starts is the bag of sorted start words. For each target, the inner loop glues together everything but one spot and looks it up.',
      ],
      note: 'normalized[:index] + normalized[index+1:] is “the tiles before the spot, then the tiles after it”.',
      scene: {
        kind: 'code',
        code: 'import "sort"\n\nfunc wordCount(startWords []string, targetWords []string) int {\n\tnormalize := func(word string) string {\n\t\tletters := []byte(word)\n\t\tsort.Slice(letters, func(left, right int) bool {\n\t\t\treturn letters[left] < letters[right]\n\t\t})\n\t\treturn string(letters)\n\t}\n\tstarts := make(map[string]struct{}, len(startWords))\n\tfor _, word := range startWords {\n\t\tstarts[normalize(word)] = struct{}{}\n\t}\n\tcount := 0\n\tfor _, target := range targetWords {\n\t\tnormalized := normalize(target)\n\t\tfor index := 0; index < len(normalized); index++ {\n\t\t\tcandidate := normalized[:index] + normalized[index+1:]\n\t\t\tif _, found := starts[candidate]; found {\n\t\t\t\tcount++\n\t\t\t\tbreak\n\t\t\t}\n\t\t}\n\t}\n\treturn count\n}\n',
        notes: [
          {
            match: 'normalize := func(word string) string',
            note: 'sorted spelling of a word',
            tone: 'orange',
            role: 'setup',
            why: 'One helper gives every shuffle of the same tiles the [[orange|same spelling]], so tack and kcat look alike.',
          },
          {
            match: 'letters := []byte(word)',
            note: 'tip the tiles out to shuffle',
            tone: 'orange',
            role: 'setup',
            why: 'Go strings cannot change, so the tiles are copied into a byte slice that sort is allowed to move around.',
          },
          {
            match: 'sort.Slice(letters',
            note: 'line the tiles up a to z',
            tone: 'orange',
            role: 'sort',
            why: 'Sorting is what makes order stop mattering: tack becomes ackt. It costs O(L log L) where the switches cost O(L).',
          },
          {
            match: 'return letters[left] < letters[right]',
            note: 'smaller letter goes first',
            tone: 'orange',
            role: 'compare',
            why: 'sort.Slice asks “should left come before right?”. Comparing bytes puts a before c before k before t.',
          },
          {
            match: 'return string(letters)',
            note: 'glue the tiles back into a word',
            tone: 'orange',
            role: 'result',
            why: 'A string can be a map key, so the sorted tiles become a word the bag can hold and look up.',
          },
          {
            match: 'starts := make(map[string]struct{}',
            note: 'the bag of sorted start words',
            tone: 'blue',
            role: 'setup',
            why: 'A set makes “is this in the bag?” instant. struct{}{} stores nothing, because only being there matters.',
          },
          {
            match: 'for _, word := range startWords',
            note: 'each word you own',
            tone: 'blue',
            role: 'loop',
            why: 'Every start word goes in the bag once, before any target is tried: ant, act, ackt.',
          },
          {
            match: 'starts[normalize(word)] = struct{}{}',
            note: 'drop each sorted word in the bag',
            tone: 'blue',
            role: 'store',
            why: 'Storing the [[orange|sorted]] spelling means a target only has to be sorted too to match any shuffle.',
          },
          {
            match: 'count := 0',
            note: 'no targets made yet',
            tone: 'green',
            role: 'setup',
            why: 'Counts the targets that are one move away. It ends at 2: tack and acti.',
          },
          {
            match: 'for _, target := range targetWords',
            note: 'try each target word',
            tone: 'green',
            role: 'loop',
            why: 'The question is asked from the target side: tack, then act, then acti.',
          },
          {
            match: 'normalized := normalize(target)',
            note: 'sort the target’s tiles too',
            tone: 'orange',
            role: 'sort',
            why: 'The target must use the same sorted spelling as the bag, so acti turns into acit before any tile is pulled.',
          },
          {
            match: 'for index := 0; index < len(normalized); index++',
            note: 'pull out each spot in turn',
            tone: 'red',
            role: 'loop',
            why: 'The added tile could be any of them, so each spot of the sorted target is tried: 0, 1, 2…',
          },
          {
            match: 'candidate := normalized[:index] + normalized[index+1:]',
            note: 'the target minus one tile',
            tone: 'purple',
            role: 'setup',
            why: 'Tiles before the spot plus tiles after it. Each try builds a new short word, the cost the bit flip avoids.',
          },
          {
            match: 'if _, found := starts[candidate]; found',
            note: 'is the rest in the bag?',
            tone: 'green',
            role: 'lookup',
            why: 'If the rest is a sorted start word, that word plus the pulled tile makes the target: act + k = tack.',
          },
          {
            match: 'count++',
            note: 'one more target made',
            tone: 'green',
            role: 'update',
            why: 'This target is one move away, so it counts once.',
          },
          {
            match: 'break',
            note: 'one hit is enough for this target',
            tone: 'pink',
            role: 'guard',
            why: 'A target counts once even if two pulls would hit, so the loop stops at the first one.',
          },
          {
            match: 'return count',
            note: 'answer: 2',
            tone: 'green',
            role: 'result',
            why: 'tack and acti can each be made with one move; act cannot, so the count is 2.',
          },
        ],
        cost: {
          time: 'sort each word, ≤ L tries per target → O(S log L + T·L)',
          space: 'the bag of start words, plus one short word → O(S + L)',
        },
      },
    },
  ],
};

export default spec;
