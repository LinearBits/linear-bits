import type { ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: s = "  the sky  is blue " → "blue is sky the".
 * Trace from the catalog Go solution:
 *   strings.Fields(s) → ["the", "sky", "is", "blue"] (every run of spaces dropped).
 *   l=0 r=3 swap → [blue sky is the]; l=1 r=2 swap → [blue is sky the]; l=2 r=1 stop.
 *   strings.Join(words, " ") → "blue is sky the".
 * (The Python solution calls words.reverse(); same list, same answer.)
 */

const S = '␣';
const chunks = ['␣␣', 'the', S, 'sky', '␣␣', 'is', S, 'blue', S];
const words = ['the', 'sky', 'is', 'blue'];
const reversed = ['blue', 'is', 'sky', 'the'];

const spec: ScribbleSpec = {
  itemId: 'prep-strings-reverse-words-in-a-string',
  title: 'How Reverse Words in a String works',
  kicker: 'A messy line of word cards: pick them up, flip the pile, lay them out neatly',
  steps: [
    {
      id: 'story',
      label: 'The messy line',
      title: 'Read the sentence back to front',
      tone: 'teal',
      body: [
        'Word cards lie on a table with uneven gaps: [[teal|␣␣the␣sky␣␣is␣blue␣]]. Each ␣ is a space.',
        'Lay the words out in **reverse order**, with exactly **one** space between words and none at the ends.',
      ],
      note: 'Goal: "blue is sky the". The messy gaps all become single spaces.',
      scene: {
        kind: 'story',
        headline: 'Words back to front, gaps tidied',
        props: [
          { icon: 'cards', label: 'Messy line', sub: 'uneven gaps', tone: 'teal' },
          {
            icon: 'letters',
            label: 'Four words',
            sub: 'the sky is blue',
            tone: 'orange',
            badge: '4',
          },
          { icon: 'flag', label: 'Goal', sub: 'blue is sky the', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'pick up', tone: 'faint', dashed: true },
          { from: 1, to: 2, label: 'reverse', tone: 'faint', dashed: true },
        ],
        footer: 'The letters inside each word stay the same.',
      },
    },
    {
      id: 'trap',
      label: 'Letters or words?',
      title: 'Reverse the words, not the letters',
      tone: 'red',
      body: [
        'Flipping the whole string letter by letter gives [[red|eulb si yks eht]]: the words come out backwards, and the messy gaps are still there.',
        'We want to move **whole words**. So first pick up the words as cards, then reverse the order of the cards.',
      ],
      note: 'Working with a list of words also makes the spacing easy: we choose it when we lay them back down.',
      scene: {
        kind: 'cards',
        headline: 'What gets reversed?',
        cards: [
          {
            title: 'Every letter',
            lines: ['eulb si yks eht', 'words read backwards', 'gaps still messy'],
            value: 'wrong ✗',
            tone: 'red',
            icon: 'letters',
          },
          {
            title: 'Every word',
            lines: ['blue is sky the', 'each word reads forwards', 'one space between'],
            value: 'right ✓',
            tone: 'green',
            icon: 'cards',
            wins: true,
          },
        ],
        footer: 'Pick up, flip the pile, lay down.',
      },
    },
    {
      id: 'fields',
      label: 'Pick up the words',
      title: 'Fields keeps the words, drops the gaps',
      tone: 'orange',
      body: [
        'Go’s [[orange|strings.Fields]] walks the line and cuts it at every run of spaces, however long. Space runs are thrown away; only words are kept.',
        'Leading and trailing spaces vanish too. We get four clean cards.',
      ],
      note: 'A run of two spaces counts the same as one: both just separate words.',
      scene: {
        kind: 'array',
        headline: 'The line, as words and space runs',
        rows: [
          { label: 'line', values: chunks, showIndex: false },
          { label: 'words', values: ['', '', '', ''] },
        ],
        frames: [
          {
            hint: 'The line is word, space run, word, space run… nine pieces in all.',
          },
          {
            hint: 'Fields drops every space run and keeps the four words in order.',
            values: [chunks, words],
            marks: [
              { row: 0, from: 0, tone: 'faint', style: 'cross' },
              { row: 0, from: 2, tone: 'faint', style: 'cross' },
              { row: 0, from: 4, tone: 'faint', style: 'cross' },
              { row: 0, from: 6, tone: 'faint', style: 'cross' },
              { row: 0, from: 8, tone: 'faint', style: 'cross' },
            ],
            links: [
              { from: [0, 1], to: [1, 0], tone: 'orange' },
              { from: [0, 3], to: [1, 1], tone: 'orange' },
              { from: [0, 5], to: [1, 2], tone: 'orange' },
              { from: [0, 7], to: [1, 3], tone: 'orange' },
            ],
            board: [{ label: 'words', value: '4 cards' }],
          },
        ],
      },
    },
    {
      id: 'swap',
      label: 'Flip the pile',
      title: 'Swap cards from both ends',
      tone: 'purple',
      body: [
        'Finger [[blue|l]] starts on the first card, finger [[orange|r]] on the last. Swap them, then both step inward.',
        'Stop when the fingers meet or cross.',
      ],
      note: 'Four cards take two swaps. The cards move whole; their letters never change.',
      scene: {
        kind: 'array',
        headline: 'The word list',
        rows: [{ label: 'words', values: words }],
        frames: [
          {
            hint: 'l = 0 (the) and r = 3 (blue).',
            pointers: [
              { at: 0, label: 'l', tone: 'blue' },
              { at: 3, label: 'r', tone: 'orange' },
            ],
          },
          {
            hint: 'Swap the and blue. Both ends are now right.',
            values: [['blue', 'sky', 'is', 'the']],
            pointers: [
              { at: 0, label: 'l', tone: 'blue' },
              { at: 3, label: 'r', tone: 'orange' },
            ],
            hops: [{ from: 0, to: 3, tone: 'purple', label: 'swap', both: true }],
            marks: [
              { from: 0, tone: 'green', style: 'done' },
              { from: 3, tone: 'green', style: 'done' },
            ],
          },
          {
            hint: 'l = 1, r = 2: swap sky and is.',
            values: [reversed],
            pointers: [
              { at: 1, label: 'l', tone: 'blue' },
              { at: 2, label: 'r', tone: 'orange' },
            ],
            hops: [{ from: 1, to: 2, tone: 'purple', label: 'swap', both: true }],
            marks: [{ from: 0, to: 3, tone: 'green', style: 'done' }],
          },
          {
            hint: 'l = 2, r = 1: the fingers crossed, so l < r is false. Stop.',
            pointers: [
              { at: 2, label: 'l', tone: 'blue' },
              { at: 1, label: 'r', tone: 'orange' },
            ],
            marks: [{ from: 0, to: 3, tone: 'green', style: 'done' }],
            say: { text: 'blue, is, sky, the: pile flipped ✓', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'join',
      label: 'Lay them down',
      title: 'Join with exactly one space',
      tone: 'green',
      body: [
        '[[green|strings.Join]] lays the cards back down with **one** space between each pair, and nothing before the first or after the last.',
        'Four words means three spaces.',
      ],
      note: 'Join only puts spaces between cards, so no stray space can sneak onto an end.',
      scene: {
        kind: 'array',
        headline: 'Join(words, " ")',
        showIndex: false,
        rows: [
          { label: 'words', values: reversed },
          { label: 'result', values: ['blue', S, 'is', S, 'sky', S, 'the'] },
        ],
        frames: [
          {
            hint: 'Each card goes down in order, with one ␣ between neighbours.',
            links: [
              { from: [0, 0], to: [1, 0], tone: 'green' },
              { from: [0, 1], to: [1, 2], tone: 'green' },
              { from: [0, 2], to: [1, 4], tone: 'green' },
              { from: [0, 3], to: [1, 6], tone: 'green' },
            ],
            marks: [
              { row: 1, from: 1, tone: 'faint', style: 'ring' },
              { row: 1, from: 3, tone: 'faint', style: 'ring' },
              { row: 1, from: 5, tone: 'faint', style: 'ring' },
            ],
            board: [{ label: 'spaces', value: '3' }],
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'blue is sky the',
      tone: 'pink',
      body: [
        'The messy line ␣␣the␣sky␣␣is␣blue␣ became [[pink|blue is sky the]].',
        'The words are back to front, every gap is a single space, and both ends are clean.',
      ],
      note: 'Answer: "blue is sky the".',
      scene: {
        kind: 'array',
        headline: 'The tidy, reversed line',
        showIndex: false,
        rows: [{ label: 'result', values: ['blue', S, 'is', S, 'sky', S, 'the'] }],
        frames: [
          {
            hint: 'Four words, three single spaces, nothing at the ends.',
            marks: [
              { from: 0, tone: 'pink', style: 'fill' },
              { from: 2, tone: 'pink', style: 'fill' },
              { from: 4, tone: 'pink', style: 'fill' },
              { from: 6, tone: 'pink', style: 'fill' },
            ],
            board: [{ label: 'answer', value: 'blue is sky the', tone: 'pink' }],
            say: { text: 'words reversed, gaps tidied ✓', tone: 'green' },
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
        'Three lines, three doodles: Fields picks up the cards, the loop flips the pile with fingers l and r, and Join lays them down with single spaces.',
      ],
      note: 'Fields treats any run of spaces, tabs or newlines as one break.',
      scene: {
        kind: 'code',
        code: 'import "strings"\n\nfunc reverseWords(s string) string {\n\twords := strings.Fields(s)\n\tfor l, r := 0, len(words)-1; l < r; l, r = l+1, r-1 {\n\t\twords[l], words[r] = words[r], words[l]\n\t}\n\treturn strings.Join(words, " ")\n}\n',
        notes: [
          {
            match: 'words := strings.Fields(s)',
            note: 'pick up the words, drop every gap',
            tone: 'orange',
            role: 'setup',
            why: 'Fields drops every run of spaces, so the messy gaps vanish: [the sky is blue].',
          },
          {
            match: 'for l, r := 0, len(words)-1; l < r; l, r = l+1, r-1 {',
            note: 'fingers at both ends; stop when they cross',
            tone: 'blue',
            role: 'loop',
            why: 'Swapping from both ends flips the pile in place; 4 cards take 2 swaps.',
          },
          {
            match: 'words[l], words[r] = words[r], words[l]',
            note: 'swap two cards',
            tone: 'purple',
            role: 'move',
            why: 'Whole words move, never letters: the and blue swap, then sky and is.',
          },
          {
            match: 'return strings.Join(words, " ")',
            note: 'lay down with one space between',
            tone: 'green',
            role: 'result',
            why: 'Join puts one space only between cards, so the result is **blue is sky the** with clean ends.',
          },
        ],
        cost: {
          time: 'split, flip and join each touch every letter once → O(n)',
          space: 'the word list and the new string → O(n)',
        },
      },
    },
  ],
};

export default spec;
