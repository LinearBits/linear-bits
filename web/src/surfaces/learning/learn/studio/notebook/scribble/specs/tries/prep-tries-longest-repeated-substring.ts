import type { GridScene, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: str = "banana" → "ana".
 * Instrumented catalog solution:
 *   tails by start: 0 banana, 1 anana, 2 nana, 3 ana, 4 na, 5 a
 *   sorted: a (5), ana (3), anana (1), banana (0), na (4), nana (2)
 *   a | ana       lcp 1 "a"    best a
 *   ana | anana   lcp 3 "ana"  best ana
 *   anana | banana lcp 0       best ana
 *   banana | na   lcp 0        best ana
 *   na | nana     lcp 2 "na"   best ana (Go keeps the first longest: len > len)
 * → "ana" (it starts at 1 and at 3, overlapping on the middle a).
 */

const _ = '';

const spell = (word: string) => Array.from({ length: 6 }, (__, i) => word[i] ?? _);

const SORTED = ['a', 'ana', 'anana', 'banana', 'na', 'nana'];

const sorted: Omit<GridScene, 'frames' | 'headline'> = {
  kind: 'grid',
  rowLabels: ['5', '3', '1', '0', '4', '2'],
  cells: SORTED.map(spell),
};

/** Compare sorted rows r-1 and r: shade the shared start, cross the first clash. */
function pair(
  r: number,
  common: number,
  clash: boolean,
): NonNullable<GridScene['frames'][number]['marks']> {
  return [
    ...(common > 0
      ? [{ r: r - 1, c: 0, r2: r, c2: common - 1, tone: 'green' as const, style: 'fill' as const }]
      : []),
    ...(clash
      ? [
          { r: r - 1, c: common, tone: 'red' as const, style: 'cross' as const },
          { r, c: common, tone: 'red' as const, style: 'cross' as const },
        ]
      : []),
  ];
}

const spec: ScribbleSpec = {
  itemId: 'prep-tries-longest-repeated-substring',
  title: 'How Longest Repeated Substring works',
  kicker: 'Cut a word into tails, line them up like a dictionary, and peek at neighbours',
  steps: [
    {
      id: 'story',
      label: 'The echo',
      title: 'Which piece of banana echoes?',
      tone: 'teal',
      body: [
        'Nina writes [[teal|banana]] on a strip of paper. She wants the **longest** run of neighbouring letters that shows up at least twice.',
        '“an” shows up twice. So does “na”. Is there anything longer? The two copies are allowed to overlap.',
      ],
      note: 'If no piece shows up twice, the answer is the empty string "".',
      scene: {
        kind: 'story',
        headline: 'The longest piece that appears twice',
        props: [
          { icon: 'letters', label: 'banana', sub: '6 letters', tone: 'teal', badge: '6' },
          { icon: 'magnifier', label: 'Look twice', sub: 'same piece again', tone: 'orange' },
          { icon: 'trophy', label: 'Longest echo', sub: 'copies may overlap', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'cut pieces', tone: 'faint' },
          { from: 1, to: 2, label: 'keep longest', tone: 'faint', dashed: true },
        ],
        footer: 'an and na both repeat. Can we beat two letters?',
      },
    },
    {
      id: 'slow-way',
      label: 'Try every piece?',
      title: 'Search for every piece?',
      tone: 'red',
      body: [
        'The obvious way: cut out every piece, then search the whole word for a second copy of it.',
        'banana has 21 pieces, and each search reads the word again. For a long text that is far too much work.',
      ],
      note: 'A word of n letters has n·(n+1)/2 pieces: 6 letters → 21.',
      scene: {
        kind: 'growth',
        headline: 'Pieces to search for',
        rows: [
          { left: '6 letters', right: '21 pieces' },
          { left: '1,000 letters', right: '500,500 pieces' },
          { left: '1 million', right: '500 billion pieces' },
        ],
        mood: 'dizzy',
        footer: 'And each piece needs its own search. Too slow.',
      },
    },
    {
      id: 'idea',
      label: 'Two tails, one start',
      title: 'An echo starts two different tails',
      tone: 'orange',
      body: [
        'A **tail** is the end part of the word from some letter on. banana has six: banana, anana, nana, ana, na, a.',
        'If a piece shows up twice, it is the [[orange|start of two different tails]]. “ana” starts the tail from spot 1 (anana) and the tail from spot 3 (ana).',
      ],
      note: 'So the question becomes: which two tails begin with the longest shared start?',
      scene: {
        kind: 'array',
        headline: 'ana in banana, two times',
        rows: [{ label: 'word', values: ['b', 'a', 'n', 'a', 'n', 'a'] }],
        frames: [
          {
            hint: 'The word banana, spots 0 to 5.',
            board: [{ label: 'tails', value: '6' }],
          },
          {
            hint: 'The tail from spot 1 is anana. Its first three letters: ana.',
            pointers: [{ at: 1, label: 'tail 1', tone: 'orange' }],
            marks: [
              { from: 1, to: 5, tone: 'faint', style: 'bracket' },
              { from: 1, to: 3, tone: 'orange', style: 'fill' },
            ],
            board: [{ label: 'tail', value: 'anana', tone: 'orange' }],
          },
          {
            hint: 'The tail from spot 3 is ana. It starts with ana too: an echo!',
            pointers: [{ at: 3, label: 'tail 3', tone: 'blue' }],
            marks: [
              { from: 3, to: 5, tone: 'faint', style: 'bracket' },
              { from: 3, to: 5, tone: 'blue', style: 'fill' },
            ],
            board: [{ label: 'tail', value: 'ana', tone: 'blue' }],
            say: { text: 'same start of two tails = a piece seen twice', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'tails',
      label: 'All six tails',
      title: 'Write down every tail',
      tone: 'green',
      body: [
        'Write each tail on its own line, labelled with the spot it starts at.',
        'In this order, tails that start alike are scattered: anana is in line 1, but its twin start ana is far away in line 3.',
      ],
      note: 'Comparing every pair of lines would still be slow. We need alike tails next to each other.',
      scene: {
        kind: 'grid',
        headline: 'Tails of banana, by start spot',
        rowLabels: ['0', '1', '2', '3', '4', '5'],
        cells: ['banana', 'anana', 'nana', 'ana', 'na', 'a'].map(spell),
        frames: [
          {
            hint: 'Six tails. Each one is one letter shorter than the one above it.',
          },
          {
            hint: 'anana (spot 1) and ana (spot 3) share the start ana, but sit two lines apart.',
            marks: [
              { r: 1, c: 0, c2: 2, tone: 'orange', style: 'fill' },
              { r: 3, c: 0, c2: 2, tone: 'orange', style: 'fill' },
            ],
          },
        ],
      },
    },
    {
      id: 'why-sort',
      label: 'Like a dictionary',
      title: 'Sort them like a dictionary',
      tone: 'purple',
      body: [
        'In a dictionary, words that start the same sit side by side: “ant” is right next to “anthem”.',
        'So sort the tails in dictionary order. Then the tail that shares the longest start with any tail is always [[purple|right next to it]]. We only compare neighbours.',
      ],
      note: 'Six tails → only five neighbour pairs to check.',
      scene: {
        kind: 'cards',
        headline: 'Where do alike tails end up?',
        cards: [
          {
            title: 'By start spot',
            lines: ['ana and anana', 'are two lines apart', 'check every pair'],
            value: '15 pairs',
            tone: 'red',
            icon: 'scroll',
          },
          {
            title: 'Sorted',
            lines: ['ana and anana', 'are neighbours', 'check next-door only'],
            value: '5 pairs',
            tone: 'green',
            icon: 'book',
            wins: true,
          },
        ],
        footer: 'Sorting brings alike tails together.',
      },
    },
    {
      id: 'walk',
      label: 'Compare neighbours',
      title: 'Compare each tail with the next one',
      tone: 'blue',
      body: [
        'Walk down the sorted list. For each pair of neighbours, count how many letters they share at the start (the [[green|common prefix]]).',
        'Keep the longest shared start seen so far. The row labels say where each tail starts in banana.',
      ],
      note: 'Go only swaps the best for a strictly longer one, so a later tie would not replace it.',
      scene: {
        ...sorted,
        headline: 'Sorted tails of banana',
        frames: [
          {
            hint: 'The six tails in dictionary order: a, ana, anana, banana, na, nana.',
            board: [{ label: 'best', value: '""' }],
          },
          {
            hint: 'a | ana: they share a, then a runs out. Shared start: a. Best so far: a.',
            marks: pair(1, 1, false),
            board: [
              { label: 'shared', value: 'a', tone: 'green' },
              { label: 'best', value: 'a', tone: 'blue' },
            ],
          },
          {
            hint: 'ana | anana: they share a, n, a, then ana runs out. New best: ana!',
            marks: pair(2, 3, false),
            board: [
              { label: 'shared', value: 'ana', tone: 'green' },
              { label: 'best', value: 'ana', tone: 'blue' },
            ],
          },
          {
            hint: 'anana | banana: a against b on the very first letter. Shared: nothing.',
            marks: pair(3, 0, true),
            board: [
              { label: 'shared', value: '""', tone: 'red' },
              { label: 'best', value: 'ana', tone: 'blue' },
            ],
          },
          {
            hint: 'banana | na: b against n. Shared: nothing again.',
            marks: pair(4, 0, true),
            board: [
              { label: 'shared', value: '""', tone: 'red' },
              { label: 'best', value: 'ana', tone: 'blue' },
            ],
          },
          {
            hint: 'na | nana: they share n, a. Two letters is shorter than ana: keep ana.',
            marks: pair(5, 2, false),
            board: [
              { label: 'shared', value: 'na', tone: 'green' },
              { label: 'best', value: 'ana', tone: 'blue' },
            ],
            say: { text: 'five pairs checked: the longest shared start is ana', tone: 'blue' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'The longest echo is ana',
      tone: 'pink',
      body: [
        'The answer is [[pink|ana]]: it starts at spot 1 and again at spot 3. The two copies overlap on the middle a, which is allowed.',
        'an and na repeat too, but they are only two letters long.',
      ],
      note: 'longestRepeatedSubstring("banana") → "ana".',
      scene: {
        kind: 'array',
        headline: 'ana inside banana',
        rows: [{ label: 'word', values: ['b', 'a', 'n', 'a', 'n', 'a'] }],
        frames: [
          {
            hint: 'The first ana: spots 1 to 3 (the tail anana).',
            pointers: [{ at: 1, label: 'from 1', tone: 'orange' }],
            marks: [{ from: 1, to: 3, tone: 'orange', style: 'bracket' }],
            board: [{ label: 'copy 1', value: 'spots 1–3', tone: 'orange' }],
          },
          {
            hint: 'The second ana: spots 3 to 5 (the tail ana). Spot 3 is in both copies.',
            pointers: [{ at: 3, label: 'from 3', tone: 'blue' }],
            marks: [
              { from: 3, to: 5, tone: 'blue', style: 'bracket' },
              { from: 3, tone: 'purple', style: 'ring' },
            ],
            board: [
              { label: 'copy 2', value: 'spots 3–5', tone: 'blue' },
              { label: 'answer', value: 'ana', tone: 'pink' },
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
        'Build the list of tails, sort it, then walk neighbour pairs. lcp counts letters from the front until two tails disagree or one runs out.',
      ],
      note: 'Sorting compares whole strings, so this simple version costs about n² log n letter checks.',
      scene: {
        kind: 'code',
        code: 'import (\n\t"sort"\n)\n\nfunc lcp(a, b string) string {\n\tn := len(a)\n\tif len(b) < n {\n\t\tn = len(b)\n\t}\n\tfor i := 0; i < n; i++ {\n\t\tif a[i] != b[i] {\n\t\t\treturn a[:i]\n\t\t}\n\t}\n\treturn a[:n]\n}\n\nfunc longestRepeatedSubstring(str string) string {\n\tn := len(str)\n\tif n == 0 {\n\t\treturn ""\n\t}\n\tsuffixes := make([]string, n)\n\tfor i := 0; i < n; i++ {\n\t\tsuffixes[i] = str[i:]\n\t}\n\tsort.Strings(suffixes)\n\tlongest := ""\n\tfor i := 1; i < n; i++ {\n\t\tcommon := lcp(suffixes[i-1], suffixes[i])\n\t\tif len(common) > len(longest) {\n\t\t\tlongest = common\n\t\t}\n\t}\n\treturn longest\n}\n',
        notes: [
          {
            match: 'n := len(a)',
            note: 'longest the shared start could be',
            tone: 'green',
            role: 'setup',
            why: 'The shared start can never be longer than the shorter tail.',
          },
          {
            match: 'if len(b) < n {',
            note: 'is the second tail the shorter one?',
            tone: 'green',
            role: 'compare',
            why: 'Either neighbour can be shorter: in banana | na the second tail has only 2 letters, so n drops to 2.',
          },
          {
            match: 'n = len(b)',
            note: 'use the shorter length',
            tone: 'green',
            role: 'update',
            why: 'So a[i] and b[i] never read past an end.',
          },
          {
            match: 'for i := 0; i < n; i++ {',
            note: 'letter by letter from the front',
            tone: 'green',
            role: 'loop',
            why: 'The echo is the run of matching letters at the start.',
          },
          {
            match: 'if a[i] != b[i] {',
            note: 'first clash: the shared start ends',
            tone: 'red',
            role: 'compare',
            why: 'anana vs banana clash on the very first letter.',
          },
          {
            match: 'return a[:i]',
            note: 'the letters before the clash',
            tone: 'red',
            role: 'result',
            why: 'Those letters appear at the start of both tails, so twice in banana.',
          },
          {
            match: 'return a[:n]',
            note: 'no clash: the whole shorter tail',
            tone: 'green',
            role: 'result',
            why: 'ana vs anana share all of ana.',
          },
          {
            match: 'n := len(str)',
            note: 'how long the word is',
            tone: 'orange',
            role: 'setup',
            why: 'banana has 6 letters, so 6 tails.',
          },
          {
            match: 'if n == 0 {',
            note: 'an empty word?',
            tone: 'red',
            role: 'guard',
            why: 'No letters means nothing can repeat.',
          },
          {
            match: 'return ""',
            note: 'no echo',
            tone: 'red',
            role: 'result',
            why: 'The empty answer.',
          },
          {
            match: 'suffixes := make([]string, n)',
            note: 'one box per tail',
            tone: 'orange',
            role: 'setup',
            why: 'Every repeated piece starts two different tails.',
          },
          {
            match: 'for i := 0; i < n; i++ {',
            note: 'each start spot',
            tone: 'orange',
            role: 'loop',
            why: 'A repeat can start at any spot, so every spot from 0 to 5 gets its own tail.',
          },
          {
            match: 'suffixes[i] = str[i:]',
            note: 'the tail from spot i',
            tone: 'orange',
            role: 'store',
            why: 'Spot 1 gives anana, spot 3 gives ana.',
          },
          {
            match: 'sort.Strings(suffixes)',
            note: 'dictionary order: alike tails meet',
            tone: 'purple',
            role: 'sort',
            why: 'Tails that share a start land next to each other, so neighbours are enough.',
          },
          {
            match: 'longest := ""',
            note: 'best echo so far: none',
            tone: 'pink',
            role: 'setup',
            why: 'Any shared start will beat an empty one.',
          },
          {
            match: 'for i := 1; i < n; i++ {',
            note: 'each pair of neighbours',
            tone: 'blue',
            role: 'loop',
            why: 'Five pairs for six sorted tails.',
          },
          {
            match: 'common := lcp(suffixes[i-1], suffixes[i])',
            note: 'compare neighbours only',
            tone: 'blue',
            role: 'lookup',
            why: 'ana | anana share ana, the longest of all pairs.',
          },
          {
            match: 'if len(common) > len(longest) {',
            note: 'strictly longer → new best (ana)',
            tone: 'pink',
            role: 'compare',
            why: 'na (2 letters) is shorter than ana, so ana stays.',
          },
          {
            match: 'longest = common',
            note: 'remember the new best',
            tone: 'pink',
            role: 'update',
            why: 'a, then ana.',
          },
          {
            match: 'return longest',
            note: 'the longest echo',
            tone: 'pink',
            role: 'result',
            why: 'banana gives ana.',
          },
        ],
        cost: {
          time: 'sorting n tails of up to n letters: O(n² log n)',
          space: 'Go tails share the word’s bytes: O(n) for the list',
        },
      },
    },
  ],
};

export default spec;
