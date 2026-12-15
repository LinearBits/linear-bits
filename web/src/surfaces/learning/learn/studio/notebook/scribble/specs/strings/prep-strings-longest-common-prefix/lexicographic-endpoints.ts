import type { ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: strs = ["flower", "flow", "flight"] → "fl" (same tags as the main explainer).
 * Trace from the instrumented Go:
 *   start smallest = largest = flower
 *   flow:   flow < flower ✓ (flow runs out first) → smallest = flow;  flow > flower ✗
 *   flight: flight < flow ✓ (i < o at index 2)    → smallest = flight; flight > flower ✗
 *   compare flight / flower: index 0 f=f, 1 l=l, 2 i≠o → stop at 2 → "fl".
 * Other sets: ["flower", "flow"] → ends flow / flower, all 4 letters match, flow runs out → "flow";
 * ["dog", "racecar", "car"] → ends car / racecar, c ≠ r at index 0 → "".
 */

const tags = [
  ['f', 'l', 'o', 'w', 'e', 'r'],
  ['f', 'l', 'o', 'w', '', ''],
  ['f', 'l', 'i', 'g', 'h', 't'],
];
const dictionary = [
  ['f', 'l', 'i', 'g', 'h', 't'],
  ['f', 'l', 'o', 'w', '', ''],
  ['f', 'l', 'o', 'w', 'e', 'r'],
];
const ends = [
  ['f', 'l', 'i', 'g', 'h', 't'],
  ['f', 'l', 'o', 'w', 'e', 'r'],
];
const cols = ['0', '1', '2', '3', '4', '5'];
const labels = ['w0', 'w1', 'w2'];

const spec: ScribbleSpec = {
  itemId: 'prep-strings-longest-common-prefix',
  solution: {
    approachId: 'lexicographic-endpoints',
    label: 'Lexicographic endpoints',
    file: 'variants/lexicographic-endpoints.go',
  },
  title: 'Common Prefix from the dictionary ends',
  kicker: 'Find the first and last tag in dictionary order, then compare just those two',
  steps: [
    {
      id: 'story',
      label: 'The name tags',
      title: 'How much do all the words start alike?',
      tone: 'teal',
      body: [
        'Three name tags: **flower**, **flow** and **flight**. Line them up at the left edge.',
        'Find the longest start that **every** tag shares. If they do not even share the first letter, the answer is the empty string.',
      ],
      scene: {
        kind: 'story',
        headline: 'The longest shared start?',
        props: [
          { icon: 'ticket', label: 'flower', sub: 'tag w0', tone: 'orange' },
          { icon: 'ticket', label: 'flow', sub: 'tag w1', tone: 'blue' },
          { icon: 'ticket', label: 'flight', sub: 'tag w2', tone: 'purple' },
        ],
        footer: 'This time: only the first and last in dictionary order.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Every tag, or just the two ends?',
      tone: 'pink',
      body: [
        'The main way reads **column by column** down every tag and stops at the first odd letter.',
        'This way is different: find the tag that comes [[blue|first]] in a dictionary and the tag that comes [[orange|last]]. Then compare only those two. Whatever start they share, every tag shares.',
      ],
      note: 'Finding the two ends compares whole tags, so the time is still O(nL) for n tags of up to L letters. Space stays O(1).',
      scene: {
        kind: 'cards',
        headline: 'Two ways to find the shared start',
        cards: [
          {
            title: 'Column scan',
            lines: ['read column 0, 1, 2 …', 'down every tag', 'the main way'],
            value: 'O(nL)',
            tone: 'blue',
            icon: 'magnifier',
          },
          {
            title: 'Two ends',
            lines: ['find dictionary first', 'and dictionary last', 'compare just those two'],
            value: 'O(nL)',
            tone: 'green',
            icon: 'book',
            wins: true,
          },
        ],
        footer: 'Here we follow the two dictionary ends.',
      },
    },
    {
      id: 'sandwich',
      label: 'The sandwich',
      title: 'The middle tags are squeezed in',
      tone: 'blue',
      body: [
        'In a dictionary, all the words that start with **fl** sit together in one block. So if the [[blue|first]] tag and the [[orange|last]] tag both start with fl, every tag in between is trapped inside that block.',
        'In dictionary order our tags read flight, flow, flower. The first and last share **fl**, so flow must start with fl too.',
      ],
      note: 'The code never sorts the tags. It only needs to know which two are the ends.',
      scene: {
        kind: 'grid',
        headline: 'The tags in dictionary order',
        rowLabels: ['w2', 'w1', 'w0'],
        colLabels: cols,
        cells: dictionary,
        frames: [
          {
            hint: 'Dictionary order: flight, then flow, then flower.',
            marks: [
              { r: 0, c: 0, c2: 5, tone: 'blue', style: 'ring' },
              { r: 2, c: 0, c2: 5, tone: 'orange', style: 'ring' },
            ],
            board: [
              { label: 'first', value: 'flight', tone: 'blue' },
              { label: 'last', value: 'flower', tone: 'orange' },
            ],
          },
          {
            hint: 'The first and the last both start with fl, then differ: i ≠ o.',
            marks: [
              { r: 0, c: 0, c2: 1, tone: 'green', style: 'fill' },
              { r: 2, c: 0, c2: 1, tone: 'green', style: 'fill' },
              { r: 0, c: 2, tone: 'red', style: 'ring' },
              { r: 2, c: 2, tone: 'red', style: 'ring' },
            ],
            board: [
              { label: 'first', value: 'flight', tone: 'blue' },
              { label: 'last', value: 'flower', tone: 'orange' },
              { label: 'both start', value: 'fl', tone: 'green' },
            ],
          },
          {
            hint: 'flow sits between them in the dictionary, so it must start with fl too.',
            marks: [{ r: 0, c: 0, r2: 2, c2: 1, tone: 'green', style: 'fill' }],
            board: [{ label: 'shared', value: 'fl', tone: 'green' }],
            say: { text: 'the two ends speak for everyone', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'find-ends',
      label: 'Find the ends',
      title: 'One pass finds the first and the last',
      tone: 'green',
      body: [
        'Both ends start as w0, flower. Each other tag is compared with them: earlier in the dictionary? It becomes the new [[blue|smallest]]. Later? The new [[orange|largest]].',
        'Dictionary order reads left to right until two letters differ. If one tag runs out first, the shorter one comes first.',
      ],
      scene: {
        kind: 'grid',
        headline: 'The tags in their own order',
        rowLabels: labels,
        colLabels: cols,
        cells: tags,
        frames: [
          {
            hint: 'Start: smallest and largest are both w0, flower.',
            marks: [{ r: 0, c: 0, c2: 5, tone: 'blue', style: 'fill' }],
            board: [
              { label: 'smallest', value: 'flower', tone: 'blue' },
              { label: 'largest', value: 'flower', tone: 'orange' },
            ],
          },
          {
            hint: 'flow vs flower: f, l, o, w all match, then flow runs out. Shorter comes first.',
            marks: [
              { r: 0, c: 0, r2: 1, c2: 3, tone: 'green', style: 'done' },
              { r: 0, c: 4, tone: 'purple', style: 'ring' },
              { r: 1, c: 4, tone: 'purple', style: 'ring' },
            ],
            board: [
              { label: 'tag', value: 'flow (w1)' },
              { label: 'smallest', value: 'flow', tone: 'blue' },
              { label: 'largest', value: 'flower', tone: 'orange' },
            ],
            say: { text: 'flow < flower: new smallest. Not larger.', tone: 'blue' },
          },
          {
            hint: 'flight vs flow: f, l match, then i comes before o. flight is the new smallest.',
            marks: [
              { r: 1, c: 0, r2: 2, c2: 1, tone: 'green', style: 'done' },
              { r: 2, c: 2, tone: 'blue', style: 'ring' },
              { r: 1, c: 2, tone: 'blue', style: 'ring' },
            ],
            arrows: [{ from: [2, 2], to: [1, 2], tone: 'blue', label: 'i < o' }],
            board: [
              { label: 'tag', value: 'flight (w2)' },
              { label: 'smallest', value: 'flight', tone: 'blue' },
              { label: 'largest', value: 'flower', tone: 'orange' },
            ],
          },
          {
            hint: 'Is flight later than flower? No: i comes before o there too. largest stays flower.',
            marks: [
              { r: 2, c: 0, c2: 5, tone: 'blue', style: 'fill' },
              { r: 0, c: 0, c2: 5, tone: 'orange', style: 'fill' },
            ],
            board: [
              { label: 'smallest', value: 'flight', tone: 'blue' },
              { label: 'largest', value: 'flower', tone: 'orange' },
            ],
            say: { text: 'the ends: flight and flower', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'compare-ends',
      label: 'Compare the ends',
      title: 'Read the two ends side by side',
      tone: 'orange',
      body: [
        'Now only two tags matter. Finger [[green|index]] walks along smallest and largest while their letters match and neither has run out.',
        'Where the finger stops, the shared start ends.',
      ],
      note: 'flow, in the middle, is not read again at all.',
      scene: {
        kind: 'grid',
        headline: 'smallest on top, largest below',
        rowLabels: ['min', 'max'],
        colLabels: cols,
        cells: ends,
        frames: [
          {
            hint: 'index starts at 0. Nothing shared yet.',
            board: [
              { label: 'index', value: '0' },
              { label: 'shared', value: '""' },
            ],
          },
          {
            hint: 'index 0: f and f. Match, so index moves to 1.',
            marks: [{ r: 0, c: 0, r2: 1, tone: 'green', style: 'done' }],
            board: [
              { label: 'index', value: '1' },
              { label: 'shared', value: '"f"', tone: 'green' },
            ],
          },
          {
            hint: 'index 1: l and l. Match, so index moves to 2.',
            marks: [{ r: 0, c: 0, r2: 1, c2: 1, tone: 'green', style: 'done' }],
            board: [
              { label: 'index', value: '2' },
              { label: 'shared', value: '"fl"', tone: 'green' },
            ],
          },
          {
            hint: 'index 2: i and o. Different! Stop with index = 2.',
            marks: [
              { r: 0, c: 0, r2: 1, c2: 1, tone: 'green', style: 'done' },
              { r: 0, c: 2, r2: 1, tone: 'red', style: 'ring' },
            ],
            board: [
              { label: 'index', value: '2', tone: 'red' },
              { label: 'return', value: 'smallest[:2]', tone: 'green' },
            ],
            say: { text: 'columns 3, 4, 5 are never read', tone: 'faint' },
          },
        ],
      },
    },
    {
      id: 'other-sets',
      label: 'Other tag sets',
      title: 'The ends work for any set of tags',
      tone: 'purple',
      body: [
        'With only **flower** and **flow**, the ends are flow and flower. All four letters of flow match, then flow runs out: the answer is **flow**.',
        'With **dog**, **racecar**, **car**, the ends are car and racecar. Their very first letters differ, c and r, so nothing is shared.',
      ],
      scene: {
        kind: 'cards',
        headline: 'Where the two ends stop',
        cards: [
          {
            title: 'flower, flow',
            lines: ['ends: flow, flower', 'flow runs out at 4'],
            value: '"flow"',
            tone: 'orange',
          },
          {
            title: 'dog racecar car',
            lines: ['ends: car, racecar', 'c ≠ r at index 0'],
            value: '""',
            tone: 'red',
          },
        ],
        footer: 'Each stop returns the first index letters of smallest.',
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'All three start with fl',
      tone: 'pink',
      body: [
        'The two ends, flight and flower, share the first **2** letters. Every tag sits between them, so every tag starts with **fl**.',
      ],
      note: 'Answer: "fl".',
      scene: {
        kind: 'grid',
        headline: 'The shared start, shaded',
        rowLabels: labels,
        colLabels: cols,
        cells: tags,
        frames: [
          {
            hint: 'Two full columns match top to bottom.',
            marks: [
              { r: 0, c: 0, r2: 2, c2: 1, tone: 'green', style: 'fill' },
              { r: 0, c: 2, tone: 'red', style: 'ring' },
              { r: 2, c: 2, tone: 'red', style: 'ring' },
            ],
            board: [{ label: 'answer', value: '"fl"', tone: 'green' }],
            say: { text: 'f and l are on every tag ✓', tone: 'green' },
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
        'The first loop keeps the two dictionary ends: Go’s < and > on strings compare them letter by letter. The second loop is the finger walking the two ends side by side.',
      ],
      note: 'smallest[:index] is a slice of a tag that already exists: no new letters are copied.',
      scene: {
        kind: 'code',
        code: 'func longestCommonPrefix(strs []string) string {\n\tif len(strs) == 0 {\n\t\treturn ""\n\t}\n\tsmallest, largest := strs[0], strs[0]\n\tfor _, value := range strs[1:] {\n\t\tif value < smallest {\n\t\t\tsmallest = value\n\t\t}\n\t\tif value > largest {\n\t\t\tlargest = value\n\t\t}\n\t}\n\tindex := 0\n\tfor index < len(smallest) && index < len(largest) && smallest[index] == largest[index] {\n\t\tindex++\n\t}\n\treturn smallest[:index]\n}\n',
        notes: [
          {
            match: 'if len(strs) == 0',
            note: 'no tags: nothing is shared',
            tone: 'purple',
            role: 'guard',
            why: 'strs[0] below would crash on an empty list, so it is answered first.',
          },
          {
            match: 'return ""',
            note: 'empty prefix',
            tone: 'purple',
            role: 'result',
            why: 'With no words, the shared start is empty.',
          },
          {
            match: 'smallest, largest := strs[0], strs[0]',
            note: 'both ends start as the first tag',
            tone: 'teal',
            role: 'setup',
            why: 'Only the dictionary-first and dictionary-last words matter; flower starts as both.',
          },
          {
            match: 'for _, value := range strs[1:]',
            note: 'compare every other tag',
            tone: 'teal',
            role: 'loop',
            why: 'One pass finds both ends, with no sort: flow, then flight.',
          },
          {
            match: 'if value < smallest',
            note: 'earlier in the dictionary: new first',
            tone: 'blue',
            role: 'compare',
            why: 'Go compares strings letter by letter: flow < flower because flow runs out first.',
          },
          {
            match: 'smallest = value',
            note: 'move the first end',
            tone: 'blue',
            role: 'update',
            why: 'flow, then flight (i < o at index 2).',
          },
          {
            match: 'if value > largest',
            note: 'later in the dictionary: new last',
            tone: 'orange',
            role: 'compare',
            why: 'Neither flow nor flight beats flower, so flower stays the last end.',
          },
          {
            match: 'largest = value',
            note: 'move the last end',
            tone: 'orange',
            role: 'update',
            why: 'Only words that sort after the current last end replace it.',
          },
          {
            match: 'index := 0',
            note: 'finger on the first letter',
            tone: 'green',
            role: 'setup',
            why: 'Counts how many leading letters the two ends share.',
          },
          {
            match:
              'for index < len(smallest) && index < len(largest) && smallest[index] == largest[index]',
            note: 'walk the two ends while they match',
            tone: 'green',
            role: 'loop',
            why: 'Anything shared by the dictionary-first and -last word is shared by every word between them.',
          },
          {
            match: 'index++',
            note: 'one more shared letter',
            tone: 'green',
            role: 'move',
            why: 'f = f, l = l; then i ≠ o stops it at 2.',
          },
          {
            match: 'return smallest[:index]',
            note: 'the start both ends share',
            tone: 'pink',
            role: 'result',
            why: 'flight[:2] = fl. Only the two ends are walked letter by letter; finding them took one string compare per word.',
          },
        ],
        cost: {
          time: 'n tag comparisons of up to L letters → O(nL)',
          space: 'two saved tags, nothing copied → O(1)',
        },
      },
    },
  ],
};

export default spec;
