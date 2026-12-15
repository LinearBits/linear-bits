import type { ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: s = " a good  day " (13 bytes; two spaces between good and day) → "day  good a".
 * Trace from the catalog solution (␣ = a space):
 *   trim: start 0 → 1, end 12 → 11; b = "a␣good␣␣day" (11 bytes).
 *   rev(0, 10) swaps (0,10) (1,9) (2,8) (3,7) (4,6), stops at l = r = 5:
 *     y␣good␣␣daa, yagood␣␣d␣a, yadood␣␣g␣a, yad␣od␣og␣a, yad␣␣doog␣a.
 *   words: i=0 j=3 rev(0,2) → day␣␣doog␣a; i=4 j=4 (empty, nothing);
 *          i=5 j=9 rev(5,8) → day␣␣good␣a; i=10 j=11 rev(10,10) (nothing).
 *   result "day␣␣good␣a".
 */

const S = '␣';
const raw = [S, 'a', S, 'g', 'o', 'o', 'd', S, S, 'd', 'a', 'y', S];
const trimmed = ['a', S, 'g', 'o', 'o', 'd', S, S, 'd', 'a', 'y'];
const flipped = ['y', 'a', 'd', S, S, 'd', 'o', 'o', 'g', S, 'a'];
const done = ['d', 'a', 'y', S, S, 'g', 'o', 'o', 'd', S, 'a'];

const spec: ScribbleSpec = {
  itemId: 'prep-strings-reverse-words',
  title: 'How Reverse Words works',
  kicker: 'Letter tiles on a shelf, flipped twice, with no second shelf to help',
  steps: [
    {
      id: 'story',
      label: 'The tile shelf',
      title: 'Turn the words around',
      tone: 'teal',
      body: [
        'Letter tiles sit on a shelf: [[teal|␣a␣good␣␣day␣]]. Each ␣ is an empty tile, a space.',
        'Make the **words** come in reverse order: day, good, a. Throw away the empty tiles at both ends, but keep every gap between words **as wide as it was**.',
      ],
      note: 'Goal: day␣␣good␣a. The double gap stays double.',
      scene: {
        kind: 'story',
        headline: 'Reverse the words, not the letters',
        props: [
          { icon: 'shelf', label: 'Tile shelf', sub: '␣a␣good␣␣day␣', tone: 'teal', badge: '13' },
          { icon: 'letters', label: 'Words', sub: 'a · good · day', tone: 'orange' },
          { icon: 'flag', label: 'Goal', sub: 'day␣␣good␣a', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, label: 'reverse', tone: 'faint', dashed: true },
        ],
        footer: 'Letters inside a word must still read forwards.',
      },
    },
    {
      id: 'two-flips',
      label: 'Two flips',
      title: 'Flip everything, then flip each word',
      tone: 'pink',
      body: [
        'Flip the whole shelf end to end and the words land in reverse order. But each word now reads **backwards**: yad, doog.',
        'So flip every word once more, on its own. Two flips undo each other inside a word, while the word order stays reversed. All of it happens [[green|on the same shelf]].',
      ],
      note: 'Flip twice = back to normal. That is why each word ends up readable again.',
      scene: {
        kind: 'cards',
        headline: 'Two flips, one shelf',
        cards: [
          {
            title: 'Flip all',
            lines: ['a␣good␣␣day', 'becomes', 'yad␣␣doog␣a'],
            value: 'order ✓',
            tone: 'orange',
            icon: 'shelf',
          },
          {
            title: 'Flip each word',
            lines: ['yad → day', 'doog → good', 'a → a'],
            value: 'letters ✓',
            tone: 'green',
            icon: 'letters',
            wins: true,
          },
        ],
        footer: 'Gaps are never moved apart, so their widths survive.',
      },
    },
    {
      id: 'trim',
      label: 'Trim the ends',
      title: 'First, drop the empty end tiles',
      tone: 'orange',
      body: [
        'Finger [[blue|start]] steps right past empty tiles at the front. Finger [[orange|end]] steps left past empty tiles at the back.',
        'Keep only the tiles from start to end.',
      ],
      note: 'Only the ends are trimmed. The double gap in the middle stays.',
      scene: {
        kind: 'array',
        headline: 'The shelf as given',
        rows: [{ label: 's', values: raw }],
        frames: [
          {
            hint: 'start = 0 and end = 12, the two ends of the shelf.',
            pointers: [
              { at: 0, label: 'start', tone: 'blue' },
              { at: 12, label: 'end', tone: 'orange' },
            ],
          },
          {
            hint: 'Tile 0 is empty: start steps to 1, the a.',
            pointers: [
              { at: 1, label: 'start', tone: 'blue' },
              { at: 12, label: 'end', tone: 'orange' },
            ],
            marks: [{ from: 0, tone: 'faint', style: 'cross' }],
          },
          {
            hint: 'Tile 12 is empty: end steps to 11, the y.',
            pointers: [
              { at: 1, label: 'start', tone: 'blue' },
              { at: 11, label: 'end', tone: 'orange' },
            ],
            marks: [
              { from: 0, tone: 'faint', style: 'cross' },
              { from: 12, tone: 'faint', style: 'cross' },
            ],
          },
          {
            hint: 'Keep tiles 1 to 11: a␣good␣␣day, 11 tiles.',
            pointers: [
              { at: 1, label: 'start', tone: 'blue' },
              { at: 11, label: 'end', tone: 'orange' },
            ],
            marks: [
              { from: 0, tone: 'faint', style: 'cross' },
              { from: 12, tone: 'faint', style: 'cross' },
              { from: 1, to: 11, tone: 'orange', style: 'bracket' },
            ],
            board: [{ label: 'b', value: 's[1 : 12]' }],
          },
        ],
      },
    },
    {
      id: 'flip-all',
      label: 'Flip the shelf',
      title: 'Flip the whole shelf end to end',
      tone: 'purple',
      body: [
        'Fingers [[blue|l]] and [[orange|r]] start at the two ends, swap their tiles, and both step inward. They stop when they meet.',
        'Eleven tiles take five swaps. The middle tile, the d of good, never moves.',
      ],
      note: 'This is rev(0, len(b) − 1). The same rev helper flips each word later.',
      scene: {
        kind: 'array',
        headline: 'rev(0, 10)',
        rows: [{ label: 'b', values: trimmed }],
        frames: [
          {
            hint: 'l = 0 (a) and r = 10 (y).',
            pointers: [
              { at: 0, label: 'l', tone: 'blue' },
              { at: 10, label: 'r', tone: 'orange' },
            ],
          },
          {
            hint: 'Swap tiles 0 and 10: a and y trade places.',
            values: [['y', S, 'g', 'o', 'o', 'd', S, S, 'd', 'a', 'a']],
            pointers: [
              { at: 0, label: 'l', tone: 'blue' },
              { at: 10, label: 'r', tone: 'orange' },
            ],
            hops: [{ from: 0, to: 10, tone: 'purple', both: true }],
          },
          {
            hint: 'l = 1, r = 9: swap the empty tile and the a.',
            values: [['y', 'a', 'g', 'o', 'o', 'd', S, S, 'd', S, 'a']],
            pointers: [
              { at: 1, label: 'l', tone: 'blue' },
              { at: 9, label: 'r', tone: 'orange' },
            ],
            hops: [{ from: 1, to: 9, tone: 'purple', both: true }],
          },
          {
            hint: 'l = 2, r = 8: swap g and d.',
            values: [['y', 'a', 'd', 'o', 'o', 'd', S, S, 'g', S, 'a']],
            pointers: [
              { at: 2, label: 'l', tone: 'blue' },
              { at: 8, label: 'r', tone: 'orange' },
            ],
            hops: [{ from: 2, to: 8, tone: 'purple', both: true }],
          },
          {
            hint: 'l = 3, r = 7: swap o and an empty tile.',
            values: [['y', 'a', 'd', S, 'o', 'd', S, 'o', 'g', S, 'a']],
            pointers: [
              { at: 3, label: 'l', tone: 'blue' },
              { at: 7, label: 'r', tone: 'orange' },
            ],
            hops: [{ from: 3, to: 7, tone: 'purple', both: true }],
          },
          {
            hint: 'l = 4, r = 6: swap o and an empty tile.',
            values: [flipped],
            pointers: [
              { at: 4, label: 'l', tone: 'blue' },
              { at: 6, label: 'r', tone: 'orange' },
            ],
            hops: [{ from: 4, to: 6, tone: 'purple', both: true }],
          },
          {
            hint: 'l = r = 5: the fingers meet, stop. The shelf reads yad␣␣doog␣a.',
            pointers: [
              { at: 5, label: 'l', tone: 'blue' },
              { at: 5, label: 'r', tone: 'orange' },
            ],
            marks: [
              { from: 0, to: 2, tone: 'purple', style: 'bracket' },
              { from: 5, to: 8, tone: 'purple', style: 'bracket' },
              { from: 10, tone: 'purple', style: 'bracket' },
            ],
            say: { text: 'words reversed, but each reads backwards', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'flip-words',
      label: 'Flip each word',
      title: 'Flip each word back',
      tone: 'green',
      body: [
        'Finger [[blue|i]] marks where a word starts. Finger [[orange|j]] runs right until it hits an empty tile or the end. Then flip the tiles from i to j − 1.',
        'Next word starts at j + 1. If that lands on an empty tile, the "word" is empty and nothing flips.',
      ],
      note: 'That empty word is how the double gap survives untouched.',
      scene: {
        kind: 'array',
        headline: 'rev(i, j − 1) for every word',
        rows: [{ label: 'b', values: flipped }],
        frames: [
          {
            hint: 'Start: i = 0. The shelf reads yad␣␣doog␣a.',
            pointers: [{ at: 0, label: 'i', tone: 'blue' }],
          },
          {
            hint: 'j runs to 3, an empty tile. Flip 0..2: yad → day. Next i = 4.',
            values: [['d', 'a', 'y', S, S, 'd', 'o', 'o', 'g', S, 'a']],
            pointers: [
              { at: 0, label: 'i', tone: 'blue' },
              { at: 3, label: 'j', tone: 'orange' },
            ],
            hops: [{ from: 0, to: 2, tone: 'green', both: true }],
            marks: [{ from: 0, to: 2, tone: 'green', style: 'done' }],
          },
          {
            hint: 'i = 4 is empty, so j stays 4: an empty word, nothing flips. Next i = 5.',
            pointers: [
              { at: 4, label: 'i', tone: 'blue' },
              { at: 4, label: 'j', tone: 'orange' },
            ],
            marks: [
              { from: 0, to: 2, tone: 'green', style: 'done' },
              { from: 3, to: 4, tone: 'faint', style: 'ring' },
            ],
          },
          {
            hint: 'j runs to 9. Flip 5..8: doog → good. Next i = 10.',
            values: [done],
            pointers: [
              { at: 5, label: 'i', tone: 'blue' },
              { at: 9, label: 'j', tone: 'orange' },
            ],
            hops: [{ from: 5, to: 8, tone: 'green', both: true }],
            marks: [
              { from: 0, to: 2, tone: 'green', style: 'done' },
              { from: 5, to: 8, tone: 'green', style: 'done' },
            ],
          },
          {
            hint: 'j runs off the end, to 11. Flip 10..10: one tile, nothing moves. i = 12: done.',
            pointers: [
              { at: 10, label: 'i', tone: 'blue' },
              { at: 11, label: 'j', tone: 'orange' },
            ],
            marks: [
              { from: 0, to: 2, tone: 'green', style: 'done' },
              { from: 5, to: 8, tone: 'green', style: 'done' },
              { from: 10, tone: 'green', style: 'done' },
            ],
            say: { text: 'every word reads forwards again ✓', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'day, good, a',
      tone: 'pink',
      body: [
        'The shelf now reads [[pink|day␣␣good␣a]]. The words are in reverse order, each one reads forwards, and the double gap is still double.',
        'No second shelf was ever used: just swaps on the one we had.',
      ],
      note: 'Answer: "day  good a".',
      scene: {
        kind: 'array',
        headline: 'The finished shelf',
        rows: [{ label: 'b', values: done }],
        frames: [
          {
            hint: 'day␣␣good␣a: no spaces at the ends, gaps kept as they were.',
            marks: [
              { from: 0, to: 2, tone: 'pink', style: 'fill' },
              { from: 5, to: 8, tone: 'pink', style: 'fill' },
              { from: 10, tone: 'pink', style: 'fill' },
              { from: 3, to: 4, tone: 'faint', style: 'bracket' },
            ],
            board: [{ label: 'answer', value: 'day␣␣good␣a', tone: 'pink' }],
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
        'trim is the start and end fingers. rev is the two-finger swap, used once on the whole shelf and once per word. The last loop is i and j finding each word.',
      ],
      note: 'b is a byte slice, so every swap happens in place on the one shelf.',
      scene: {
        kind: 'code',
        code: "func reverseWords(s string) string {\n\tb := []byte(s)\n\ttrim := func() {\n\t\tstart, end := 0, len(b)-1\n\t\tfor start <= end && b[start] == ' ' {\n\t\t\tstart++\n\t\t}\n\t\tfor end >= start && b[end] == ' ' {\n\t\t\tend--\n\t\t}\n\t\tb = b[start : end+1]\n\t}\n\ttrim()\n\trev := func(l, r int) {\n\t\tfor l < r {\n\t\t\tb[l], b[r] = b[r], b[l]\n\t\t\tl++\n\t\t\tr--\n\t\t}\n\t}\n\trev(0, len(b)-1)\n\ti := 0\n\tfor i < len(b) {\n\t\tj := i\n\t\tfor j < len(b) && b[j] != ' ' {\n\t\t\tj++\n\t\t}\n\t\trev(i, j-1)\n\t\ti = j + 1\n\t}\n\treturn string(b)\n}\n",
        notes: [
          {
            match: 'b := []byte(s)',
            note: 'the shelf as tiles we can swap',
            tone: 'teal',
            role: 'setup',
            why: 'Go strings cannot change, but a byte slice can, so every flip happens [[green|on the same shelf]].',
          },
          {
            match: 'trim := func() {',
            note: 'helper: drop empty end tiles',
            tone: 'orange',
            role: 'setup',
            why: 'The answer has no spaces at its ends, so those tiles must go before flipping.',
          },
          {
            match: 'start, end := 0, len(b)-1',
            note: 'fingers at both ends of the shelf',
            tone: 'orange',
            role: 'setup',
            why: 'start begins at tile 0 and end at tile 12 of ␣a␣good␣␣day␣.',
          },
          {
            match: "for start <= end && b[start] == ' ' {",
            note: 'start steps past front spaces',
            tone: 'blue',
            role: 'loop',
            why: 'One empty tile at the front, so start moves from 0 to 1.',
          },
          {
            match: 'start++',
            note: 'skip one front space',
            tone: 'blue',
            role: 'move',
            why: 'start stops on the a.',
          },
          {
            match: "for end >= start && b[end] == ' ' {",
            note: 'end steps past back spaces',
            tone: 'orange',
            role: 'loop',
            why: 'One empty tile at the back, so end moves from 12 to 11.',
          },
          {
            match: 'end--',
            note: 'skip one back space',
            tone: 'orange',
            role: 'move',
            why: 'end stops on the y of day.',
          },
          {
            match: 'b = b[start : end+1]',
            note: 'keep tiles start..end',
            tone: 'orange',
            role: 'update',
            why: 'The shelf becomes a␣good␣␣day; the double gap in the middle stays.',
          },
          {
            match: 'trim()',
            note: 'trim the ends now',
            tone: 'orange',
            role: 'recurse',
            why: 'Trimming first means the two flips only ever see words and inner gaps.',
          },
          {
            match: 'rev := func(l, r int) {',
            note: 'helper: flip tiles l..r in place',
            tone: 'purple',
            role: 'setup',
            why: 'The same two-finger swap flips the whole shelf once and each word once.',
          },
          {
            match: 'for l < r {',
            note: 'until the fingers meet',
            tone: 'purple',
            role: 'loop',
            why: 'When l and r meet, the middle tile stays put: 11 tiles take 5 swaps.',
          },
          {
            match: 'b[l], b[r] = b[r], b[l]',
            note: 'swap the two outer tiles',
            tone: 'purple',
            role: 'move',
            why: 'Swapping the outer pair moves each tile to its mirror spot.',
          },
          {
            match: 'l++',
            note: 'left finger steps in',
            tone: 'blue',
            role: 'move',
            why: 'Both fingers move toward the middle after every swap.',
          },
          {
            match: 'r--',
            note: 'right finger steps in',
            tone: 'orange',
            role: 'move',
            why: '…so each pair of tiles is swapped exactly once.',
          },
          {
            match: 'rev(0, len(b)-1)',
            note: 'flip the whole shelf',
            tone: 'purple',
            role: 'recurse',
            why: 'Words land in reverse order but read backwards: yad␣␣doog␣a.',
          },
          {
            match: 'i := 0',
            note: 'finger i at the first word',
            tone: 'blue',
            role: 'setup',
            why: 'i marks where each word starts.',
          },
          {
            match: 'for i < len(b) {',
            note: 'find words until the shelf ends',
            tone: 'blue',
            role: 'loop',
            why: 'i jumps word to word, so a condition loop fits.',
          },
          {
            match: 'j := i',
            note: 'j starts at the word’s first tile',
            tone: 'orange',
            role: 'setup',
            why: 'j will run right to find where this word ends.',
          },
          {
            match: "for j < len(b) && b[j] != ' ' {",
            note: 'j runs to the end of the word',
            tone: 'orange',
            role: 'loop',
            why: "j stops on a space or the shelf's end: 3 for yad, 9 for doog.",
          },
          {
            match: 'j++',
            note: 'one more letter in this word',
            tone: 'orange',
            role: 'move',
            why: 'j moves past every letter of the word.',
          },
          {
            match: 'rev(i, j-1)',
            note: 'flip this word back',
            tone: 'green',
            role: 'recurse',
            why: 'A second flip undoes the first inside the word: yad → day, doog → good.',
          },
          {
            match: 'i = j + 1',
            note: 'next word starts past the space',
            tone: 'blue',
            role: 'move',
            why: 'At i = 4 that lands on the second gap tile, an empty word: nothing flips, so the gap stays double.',
          },
          {
            match: 'return string(b)',
            note: 'the shelf: day␣␣good␣a',
            tone: 'pink',
            role: 'result',
            why: 'Words reversed, each reads forwards, the double gap kept: "day  good a".',
          },
        ],
        cost: {
          time: 'trim + two flips, each tile touched a few times → O(n)',
          space: 'the byte copy of s; the flips need no more → O(n)',
        },
      },
    },
  ],
};

export default spec;
