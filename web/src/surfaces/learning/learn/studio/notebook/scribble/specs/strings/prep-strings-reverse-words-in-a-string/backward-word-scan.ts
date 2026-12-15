import type { ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: s = "  the sky  is blue " (19 characters, indexes 0..18) → "blue is sky the".
 * Trace of the backward word scan (Go, instrumented):
 *   end=18 is a space → skip to 17; start walks to 13; grab s[14:18] = "blue"; end = 12.
 *   end=12 is a letter; start walks to 10; grab s[11:13] = "is"; end = 9.
 *   end=9 is a space → skip to 8; start walks to 5; grab s[6:9] = "sky"; end = 4.
 *   end=4 is a letter; start walks to 1; grab s[2:5] = "the"; end = 0.
 *   end=0 is a space → skip to -1 → break. Join → "blue is sky the".
 * The walk draws the line as 9 pieces (words and space runs) because 19 boxes do not
 * fit one row; the board chips give the real character indexes.
 * Also run: "   " → "" and "  hi  " → "hi".
 */

const S = '␣';
const chunks = ['␣␣', 'the', S, 'sky', '␣␣', 'is', S, 'blue', S];
const tail = [S, S, 'i', 's', S, 'b', 'l', 'u', 'e', S];
const reversed = ['blue', 'is', 'sky', 'the'];
const E = '';

const spec: ScribbleSpec = {
  itemId: 'prep-strings-reverse-words-in-a-string',
  solution: {
    approachId: 'backward-word-scan',
    label: 'Backward word scan',
    file: 'variants/backward-word-scan.go',
  },
  title: 'Reverse Words by scanning backward',
  kicker: 'Read the messy line from its right end and pick up each word as you meet it',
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
            sub: 'blue, is, sky, the',
            tone: 'orange',
            badge: '4',
          },
          { icon: 'flag', label: 'Goal', sub: 'blue is sky the', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'read backward', tone: 'faint', dashed: true },
          { from: 1, to: 2, label: 'join', tone: 'faint', dashed: true },
        ],
        footer: 'This time: start at the right end and read word by word.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Flip the pile, or read from the end?',
      tone: 'pink',
      body: [
        'The main way picks up every word from left to right, flips the pile of cards, then joins them with single spaces.',
        'This way never flips anything. Two fingers read the line [[green|from the right end]], so the words are picked up already in reverse order.',
      ],
      note: 'Both look at each letter about once and keep a word list: O(n) time and O(n) space.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to reverse the words',
        cards: [
          {
            title: 'Split + Reverse',
            lines: ['pick up words left to right', 'flip the pile', 'the main way'],
            value: 'O(n)',
            tone: 'blue',
            icon: 'cards',
          },
          {
            title: 'Backward scan',
            lines: ['start at the right end', 'skip gaps, grab a word', 'words come out reversed'],
            value: 'O(n)',
            tone: 'green',
            icon: 'magnifier',
            wins: true,
          },
        ],
        footer: 'Here we follow the backward scan.',
      },
    },
    {
      id: 'key-idea',
      label: 'Two fingers',
      title: 'end finds a word, start finds its front',
      tone: 'orange',
      body: [
        'Both fingers move **left**. [[orange|end]] skips spaces until it sits on the last letter of a word. [[blue|start]] then walks left from end until it hits a space.',
        'The word is exactly the letters between them: from start + 1 up to end.',
      ],
      note: 'Here is the right end of the line, ␣␣is␣blue␣ (indexes 9 to 18). The board gives the real indexes.',
      scene: {
        kind: 'array',
        headline: 'The right end of the line',
        showIndex: false,
        rows: [{ label: 'line', values: tail }],
        frames: [
          {
            hint: 'end starts on the very last character, index 18. It is a space.',
            pointers: [{ at: 9, label: 'end', tone: 'orange' }],
            board: [{ label: 'end', value: '18', tone: 'orange' }],
          },
          {
            hint: 'A space cannot end a word, so end steps left to index 17: the e of blue.',
            pointers: [{ at: 8, label: 'end', tone: 'orange' }],
            marks: [{ from: 9, tone: 'faint', style: 'cross' }],
            board: [{ label: 'end', value: '17', tone: 'orange' }],
          },
          {
            hint: 'start begins at end and walks left over u, l, b until it hits the space at 13.',
            pointers: [
              { at: 4, label: 'start', tone: 'blue' },
              { at: 8, label: 'end', tone: 'orange' },
            ],
            marks: [
              { from: 9, tone: 'faint', style: 'cross' },
              { from: 5, to: 8, tone: 'teal', style: 'bracket' },
            ],
            board: [
              { label: 'end', value: '17', tone: 'orange' },
              { label: 'start', value: '13', tone: 'blue' },
            ],
          },
          {
            hint: 'The word is s[14:18], the letters between the fingers: blue. Grab it!',
            pointers: [
              { at: 4, label: 'start', tone: 'blue' },
              { at: 8, label: 'end', tone: 'orange' },
            ],
            marks: [
              { from: 9, tone: 'faint', style: 'cross' },
              { from: 5, to: 8, tone: 'green', style: 'fill' },
            ],
            board: [
              { label: 'word', value: 's[14:18]', tone: 'green' },
              { label: 'reads', value: 'blue', tone: 'green' },
            ],
            say: { text: 'next, end jumps to start − 1 = 12', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Scan the line',
      title: 'Grab the words from right to left',
      tone: 'blue',
      body: [
        'Here is the whole line as words and space runs. Each round, [[orange|end]] skips any gap, [[blue|start]] runs to the front of the word, and the word goes onto the list.',
        'Then end jumps to start − 1, just past the space start stopped on.',
      ],
      note: 'The board shows the real character indexes, 0 to 18.',
      scene: {
        kind: 'array',
        headline: 's = ␣␣the␣sky␣␣is␣blue␣',
        rows: [
          { label: 'line', values: chunks, showIndex: false },
          { label: 'words', values: [E, E, E, E] },
        ],
        frames: [
          {
            hint: 'Start: end = 18, the last character. It is a space. The word list is empty.',
            pointers: [{ at: 8, label: 'end', tone: 'orange' }],
            board: [{ label: 'end', value: '18', tone: 'orange' }],
          },
          {
            hint: 'end skips left over the space to 17, the e of blue.',
            pointers: [{ at: 7, label: 'end', tone: 'orange' }],
            marks: [{ from: 8, tone: 'faint', style: 'cross' }],
            board: [{ label: 'end', value: '17', tone: 'orange' }],
          },
          {
            hint: 'start walks back over blue to the space at 13. Grab blue: the first word.',
            values: [chunks, ['blue', E, E, E]],
            pointers: [
              { at: 6, label: 'start', tone: 'blue' },
              { at: 7, label: 'end', tone: 'orange' },
            ],
            marks: [
              { from: 8, tone: 'faint', style: 'cross' },
              { from: 7, tone: 'green', style: 'fill' },
            ],
            links: [{ from: [0, 7], to: [1, 0], tone: 'green' }],
            board: [
              { label: 'start', value: '13', tone: 'blue' },
              { label: 'grab', value: 'blue', tone: 'green' },
            ],
          },
          {
            hint: 'end = 13 − 1 = 12 is already a letter. start walks to the gap at 10. Grab is.',
            values: [chunks, ['blue', 'is', E, E]],
            pointers: [
              { at: 4, label: 'start', tone: 'blue' },
              { at: 5, label: 'end', tone: 'orange' },
            ],
            marks: [
              { from: 6, tone: 'faint', style: 'cross' },
              { from: 7, tone: 'green', style: 'done' },
              { from: 8, tone: 'faint', style: 'cross' },
              { from: 5, tone: 'green', style: 'fill' },
            ],
            links: [{ from: [0, 5], to: [1, 1], tone: 'green' }],
            board: [
              { label: 'end', value: '12', tone: 'orange' },
              { label: 'start', value: '10', tone: 'blue' },
              { label: 'grab', value: 'is', tone: 'green' },
            ],
          },
          {
            hint: 'end = 9 lands on a space, so it skips left to 8, the y of sky.',
            pointers: [{ at: 3, label: 'end', tone: 'orange' }],
            marks: [
              { from: 4, tone: 'faint', style: 'cross' },
              { from: 5, tone: 'green', style: 'done' },
              { from: 6, tone: 'faint', style: 'cross' },
              { from: 7, tone: 'green', style: 'done' },
              { from: 8, tone: 'faint', style: 'cross' },
            ],
            board: [{ label: 'end', value: '8', tone: 'orange' }],
          },
          {
            hint: 'start walks back over sky to the space at 5. Grab sky.',
            values: [chunks, ['blue', 'is', 'sky', E]],
            pointers: [
              { at: 2, label: 'start', tone: 'blue' },
              { at: 3, label: 'end', tone: 'orange' },
            ],
            marks: [
              { from: 3, tone: 'green', style: 'fill' },
              { from: 4, tone: 'faint', style: 'cross' },
              { from: 5, tone: 'green', style: 'done' },
              { from: 6, tone: 'faint', style: 'cross' },
              { from: 7, tone: 'green', style: 'done' },
              { from: 8, tone: 'faint', style: 'cross' },
            ],
            links: [{ from: [0, 3], to: [1, 2], tone: 'green' }],
            board: [
              { label: 'start', value: '5', tone: 'blue' },
              { label: 'grab', value: 'sky', tone: 'green' },
            ],
          },
          {
            hint: 'end = 4, the e of the. start walks back to 1, inside the front gap. Grab the.',
            values: [chunks, reversed],
            pointers: [
              { at: 0, label: 'start', tone: 'blue' },
              { at: 1, label: 'end', tone: 'orange' },
            ],
            marks: [
              { from: 1, tone: 'green', style: 'fill' },
              { from: 2, tone: 'faint', style: 'cross' },
              { from: 3, tone: 'green', style: 'done' },
              { from: 4, tone: 'faint', style: 'cross' },
              { from: 5, tone: 'green', style: 'done' },
              { from: 6, tone: 'faint', style: 'cross' },
              { from: 7, tone: 'green', style: 'done' },
              { from: 8, tone: 'faint', style: 'cross' },
            ],
            links: [{ from: [0, 1], to: [1, 3], tone: 'green' }],
            board: [
              { label: 'end', value: '4', tone: 'orange' },
              { label: 'start', value: '1', tone: 'blue' },
              { label: 'grab', value: 'the', tone: 'green' },
            ],
          },
          {
            hint: 'end = 0 is a space. Skipping it drops end to −1, off the front: the scan stops.',
            pointers: [{ at: -1, label: 'end', tone: 'orange' }],
            marks: [
              { from: 0, tone: 'faint', style: 'cross' },
              { row: 1, from: 0, to: 3, tone: 'green', style: 'done' },
            ],
            board: [
              { label: 'end', value: '−1', tone: 'orange' },
              { label: 'words', value: 'blue is sky the', tone: 'green' },
            ],
            say: { text: 'the list is already in reverse order ✓', tone: 'green' },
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
        'Nothing needs flipping: the list already reads blue, is, sky, the. [[green|strings.Join]] lays the cards down with **one** space between each pair, and nothing before the first or after the last.',
      ],
      note: 'All the messy gaps were skipped by end, so they never reach the list.',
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
            hint: 'Each card goes down in the order it was grabbed, with one ␣ between neighbours.',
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
        'The words came out back to front simply because we read from the end. Every gap is a single space, and both ends are clean.',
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
            say: { text: 'read from the end, gaps skipped ✓', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'edges',
      label: 'Odd lines',
      title: 'Lines with no words, or one',
      tone: 'orange',
      body: [
        'A line of only spaces: end skips every one and falls off the front at −1 before any word is grabbed. The list stays empty and Join gives "".',
        'A line like ␣␣hi␣␣ gives one word, [[orange|hi]], and Join has nothing to put a space between.',
      ],
      scene: {
        kind: 'cards',
        headline: 'Each one run through the solution',
        cards: [
          {
            title: 'Only spaces',
            lines: ['end skips them all', 'falls off at −1', 'no words grabbed'],
            value: '""',
            tone: 'purple',
          },
          {
            title: '␣␣hi␣␣',
            lines: ['skip 2 spaces', 'grab hi', 'skip the rest'],
            value: '"hi"',
            tone: 'blue',
          },
        ],
        footer: 'Gaps at either end are skipped like any other gap.',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'end and start are the two fingers. The first inner loop is end skipping a gap, the second is start running to the front of the word, and append grabs it.',
      ],
      note: 'There is no flip anywhere: reading from the end does the reversing.',
      scene: {
        kind: 'code',
        code: 'import "strings"\n\nfunc reverseWords(s string) string {\n\twords := make([]string, 0)\n\tfor end := len(s) - 1; end >= 0; {\n\t\tfor end >= 0 && s[end] == \' \' {\n\t\t\tend--\n\t\t}\n\t\tif end < 0 {\n\t\t\tbreak\n\t\t}\n\t\tstart := end\n\t\tfor start >= 0 && s[start] != \' \' {\n\t\t\tstart--\n\t\t}\n\t\twords = append(words, s[start+1:end+1])\n\t\tend = start - 1\n\t}\n\treturn strings.Join(words, " ")\n}\n',
        notes: [
          {
            match: 'words := make([]string, 0)',
            note: 'the word list starts empty',
            tone: 'green',
            role: 'setup',
            why: 'Words are collected already in reverse, because the scan starts at the end of the line.',
          },
          {
            match: 'for end := len(s) - 1; end >= 0;',
            note: 'end starts on the last character',
            tone: 'orange',
            role: 'loop',
            why: 'Reading from the back finds blue first, so no reverse step is needed later.',
          },
          {
            match: "for end >= 0 && s[end] == ' '",
            note: 'skip a gap: end steps left',
            tone: 'orange',
            role: 'loop',
            why: 'Extra spaces between or after words are never copied, so they vanish for free.',
          },
          {
            match: 'end--',
            note: 'one space skipped',
            tone: 'orange',
            role: 'move',
            why: 'From 18 to 17 at the start.',
          },
          {
            match: 'if end < 0',
            note: 'fell off the front: no words left',
            tone: 'red',
            role: 'guard',
            why: 'Only leading spaces were left, so there is no word to grab.',
          },
          {
            match: 'break',
            note: 'stop scanning',
            tone: 'red',
            role: 'guard',
            why: 'Without it, the empty slice s[0:0] would be added as a word before the loop condition noticed end < 0.',
          },
          {
            match: 'start := end',
            note: 'start begins on the word’s last letter',
            tone: 'blue',
            role: 'setup',
            why: 'A second finger finds where this word begins.',
          },
          {
            match: "for start >= 0 && s[start] != ' '",
            note: 'walk left over the letters',
            tone: 'blue',
            role: 'loop',
            why: 'Stops on the space before the word, or just past the front.',
          },
          {
            match: 'start--',
            note: 'one letter left',
            tone: 'blue',
            role: 'move',
            why: 'For blue, start walks from 17 to 13.',
          },
          {
            match: 'words = append(words, s[start+1:end+1])',
            note: 'grab the letters between the fingers',
            tone: 'green',
            role: 'push',
            why: 'A slice of s, no copying letter by letter: s[14:18] = blue.',
          },
          {
            match: 'end = start - 1',
            note: 'jump past the space start found',
            tone: 'orange',
            role: 'move',
            why: 'start sits on a space, so the next search begins one spot to its left.',
          },
          {
            match: 'return strings.Join(words, " ")',
            note: 'one space between words',
            tone: 'green',
            role: 'result',
            why: 'Join adds exactly one space between words: blue is sky the.',
          },
        ],
        cost: {
          time: 'end and start pass each character once → O(n)',
          space: 'the word list and the joined string → O(n)',
        },
      },
    },
  ],
};

export default spec;
