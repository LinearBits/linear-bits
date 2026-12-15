import type { ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: strs = ["flower", "flow", "flight"] → "fl".
 * Trace from the catalog solution (Python and Go agree):
 *   i=0 c='f': j=1 flow[0]='f' ✓  j=2 flight[0]='f' ✓
 *   i=1 c='l': j=1 'l' ✓          j=2 'l' ✓
 *   i=2 c='o': j=1 'o' ✓          j=2 flight[2]='i' ≠ 'o' → return strs[0][:2] = "fl"
 * Other stops: ["flower", "flow"] would end at i=4 (flow is too short) → "flow";
 * ["flow", "flower"] runs the ruler out with no clash → return strs[0] = "flow";
 * ["dog", "racecar", "car"] ends at i=0 → "".
 */

const words = [
  ['f', 'l', 'o', 'w', 'e', 'r'],
  ['f', 'l', 'o', 'w', '', ''],
  ['f', 'l', 'i', 'g', 'h', 't'],
];
const cols = ['0', '1', '2', '3', '4', '5'];
const labels = ['w0', 'w1', 'w2'];

const spec: ScribbleSpec = {
  itemId: 'prep-strings-longest-common-prefix',
  title: 'How Longest Common Prefix works',
  kicker: 'Three name tags lined up, read one column at a time',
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
        footer: 'A prefix is the start of a word: f, fl, flo …',
      },
    },
    {
      id: 'ideas',
      label: 'Guess or scan?',
      title: 'Do not re-read the same letters',
      tone: 'red',
      body: [
        'One way: try the start **f**, then **fl**, then **flo**, and check each guess against every word from the beginning. The early letters get read again and again.',
        'Better: read **column by column**. Each column is read once, and the first odd letter ends the hunt.',
      ],
      scene: {
        kind: 'cards',
        headline: 'Two ways to find the shared start',
        cards: [
          {
            title: 'Grow a guess',
            lines: ['check f, then fl, then flo', 're-reads the start', 'every time'],
            value: 'slower',
            tone: 'red',
          },
          {
            title: 'Column scan',
            lines: ['read column 0, 1, 2 …', 'each letter once', 'stop at first clash'],
            value: 'faster',
            tone: 'green',
            icon: 'magnifier',
            wins: true,
          },
        ],
        footer: 'Columns go left to right; inside a column, top to bottom.',
      },
    },
    {
      id: 'ruler',
      label: 'The first word rules',
      title: 'The first word is the ruler',
      tone: 'blue',
      body: [
        'The shared start can never be longer than the **first** word. So the first word w0 is the ruler: column i asks “does every other word also have w0’s letter here?”',
        'w1 is the shortest tag. It has no letters in columns 4 and 5.',
      ],
      scene: {
        kind: 'grid',
        headline: 'Tags lined up at the left edge',
        rowLabels: labels,
        colLabels: cols,
        cells: words,
        frames: [
          {
            hint: 'w0 gives the letter to match in each column. Blank boxes: w1 ran out.',
            marks: [
              { r: 0, c: 0, c2: 5, tone: 'blue', style: 'fill' },
              { r: 1, c: 4, c2: 5, tone: 'faint', style: 'cross' },
            ],
            board: [
              { label: 'ruler', value: 'flower (6)', tone: 'blue' },
              { label: 'shortest', value: 'flow (4)' },
            ],
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Column by column',
      title: 'Check one column at a time',
      tone: 'green',
      body: [
        'Finger [[green|i]] picks a column and reads w0’s letter c. Then finger j walks down the other tags.',
        'The moment a tag has a different letter, or no letter at all, stop: the answer is w0’s first i letters.',
      ],
      scene: {
        kind: 'grid',
        headline: 'Column scan over three tags',
        rowLabels: labels,
        colLabels: cols,
        cells: words,
        frames: [
          {
            hint: 'Three tags lined up. Nothing checked yet.',
            board: [{ label: 'prefix', value: '""' }],
          },
          {
            hint: 'i = 0: c is f. flow has f ✓, flight has f ✓.',
            marks: [{ r: 0, c: 0, r2: 2, tone: 'green', style: 'done' }],
            arrows: [
              { from: [0, 0], to: [1, 0], tone: 'green' },
              { from: [0, 0], to: [2, 0], tone: 'green' },
            ],
            board: [
              { label: 'c', value: 'f' },
              { label: 'prefix', value: '"f"', tone: 'green' },
            ],
          },
          {
            hint: 'i = 1: c is l. flow has l ✓, flight has l ✓.',
            marks: [
              { r: 0, c: 0, r2: 2, tone: 'green', style: 'done' },
              { r: 0, c: 1, r2: 2, tone: 'green', style: 'done' },
            ],
            arrows: [
              { from: [0, 1], to: [1, 1], tone: 'green' },
              { from: [0, 1], to: [2, 1], tone: 'green' },
            ],
            board: [
              { label: 'c', value: 'l' },
              { label: 'prefix', value: '"fl"', tone: 'green' },
            ],
          },
          {
            hint: 'i = 2: c is o. j = 1: flow has o ✓. Now j = 2…',
            marks: [
              { r: 0, c: 0, r2: 2, c2: 1, tone: 'green', style: 'done' },
              { r: 0, c: 2, tone: 'blue', style: 'ring' },
              { r: 1, c: 2, tone: 'green', style: 'fill' },
            ],
            arrows: [{ from: [0, 2], to: [1, 2], tone: 'green' }],
            board: [
              { label: 'c', value: 'o' },
              { label: 'j', value: '1 ✓' },
              { label: 'prefix', value: '"fl"' },
            ],
          },
          {
            hint: 'j = 2: flight has i, not o. Stop! Return w0’s first 2 letters.',
            marks: [
              { r: 0, c: 0, r2: 2, c2: 1, tone: 'green', style: 'done' },
              { r: 0, c: 2, tone: 'blue', style: 'ring' },
              { r: 2, c: 2, tone: 'red', style: 'cross' },
            ],
            arrows: [{ from: [0, 2], to: [2, 2], tone: 'red', label: 'i ≠ o' }],
            board: [
              { label: 'c', value: 'o' },
              { label: 'j', value: '2 ✗', tone: 'red' },
              { label: 'return', value: 'flower[:2]', tone: 'green' },
            ],
            say: { text: 'columns 3, 4, 5 are never read', tone: 'faint' },
          },
        ],
      },
    },
    {
      id: 'stops',
      label: 'Ways to stop',
      title: 'Three ways the scan can end',
      tone: 'orange',
      body: [
        'A **different letter** ends it, like i under o. A tag that **runs out** ends it too: with only flower and flow, column 4 has no letter in flow, so the answer is flow.',
        'If the ruler itself runs out with no clash, the whole first word is shared.',
      ],
      scene: {
        kind: 'cards',
        headline: 'When does finger i stop?',
        cards: [
          {
            title: 'Letter clash',
            lines: ['our 3 tags', 'col 2: o vs i'],
            value: '"fl"',
            tone: 'red',
          },
          {
            title: 'Tag runs out',
            lines: ['flower, flow', 'col 4: flow ends'],
            value: '"flow"',
            tone: 'orange',
          },
          {
            title: 'Ruler ends',
            lines: ['flow, flower', 'w0 ends: col 4'],
            value: '"flow"',
            tone: 'purple',
          },
        ],
        footer: 'Each stop returns w0’s first i letters.',
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'All three start with fl',
      tone: 'pink',
      body: [
        'Columns 0 and 1 matched in every tag. Column 2 broke. So the shared start is the first **2** letters of flower: **fl**.',
      ],
      note: 'Answer: "fl".',
      scene: {
        kind: 'grid',
        headline: 'The shared start, shaded',
        rowLabels: labels,
        colLabels: cols,
        cells: words,
        frames: [
          {
            hint: 'Two full columns match top to bottom.',
            marks: [
              { r: 0, c: 0, r2: 2, c2: 1, tone: 'green', style: 'fill' },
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
        'Finger i walks the ruler’s columns and c is its letter. Finger j walks down the other tags. One test covers both stops: a tag that ran out, or a different letter.',
      ],
      scene: {
        kind: 'code',
        code: 'func longestCommonPrefix(strs []string) string {\n\tif len(strs) == 0 {\n\t\treturn ""\n\t}\n\tfor i := 0; i < len(strs[0]); i++ {\n\t\tc := strs[0][i]\n\t\tfor j := 1; j < len(strs); j++ {\n\t\t\tif i >= len(strs[j]) || strs[j][i] != c {\n\t\t\t\treturn strs[0][:i]\n\t\t\t}\n\t\t}\n\t}\n\treturn strs[0]\n}\n',
        notes: [
          {
            match: 'if len(strs) == 0 {',
            note: 'no tags: nothing is shared',
            tone: 'purple',
            role: 'guard',
            why: 'With no tags there is no ruler to read, and strs[0] would crash.',
          },
          {
            match: 'return ""',
            note: 'empty start for no tags',
            tone: 'purple',
            role: 'result',
            why: 'The empty string is the only safe answer when there are no words.',
          },
          {
            match: 'for i := 0; i < len(strs[0]); i++ {',
            note: 'finger i: the ruler’s columns',
            tone: 'green',
            role: 'loop',
            why: 'The shared start can never be longer than the first word, so flower is the [[blue|ruler]].',
          },
          {
            match: 'c := strs[0][i]',
            note: 'the letter to match in this column',
            tone: 'blue',
            role: 'setup',
            why: 'Every other tag must have this same letter in column i: f, then l, then o.',
          },
          {
            match: 'for j := 1; j < len(strs); j++ {',
            note: 'finger j: down the other tags',
            tone: 'green',
            role: 'loop',
            why: 'Each column is read once across all tags, so early letters are never re-read.',
          },
          {
            match: 'if i >= len(strs[j]) || strs[j][i] != c {',
            note: 'ran out, or a different letter',
            tone: 'red',
            role: 'compare',
            why: 'Column 2: flight has i where flower has o, so the hunt ends. A too-short tag ends it too.',
          },
          {
            match: 'return strs[0][:i]',
            note: 'the first i letters are shared',
            tone: 'pink',
            role: 'result',
            why: "The break came at i = 2, so the answer is flower's first 2 letters: **fl**.",
          },
          {
            match: 'return strs[0]',
            note: 'the whole ruler is shared',
            tone: 'pink',
            role: 'result',
            why: 'If no column ever clashed, every tag starts with the whole first word.',
          },
        ],
        cost: {
          time: 'each letter read at most once → O(total letters)',
          space: 'the answer is a slice of the first word → O(1)',
        },
      },
    },
  ],
};

export default spec;
