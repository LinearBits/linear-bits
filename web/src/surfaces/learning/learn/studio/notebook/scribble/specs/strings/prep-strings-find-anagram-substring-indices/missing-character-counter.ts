import type { ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: s = "cbaebabacd", p = "abc" → [0, 6].
 * Trace of the Go variant (needed for a..e; the other 21 boxes stay 0):
 *   start needed [1,1,1,0,0], missing 3
 *   r0 +c [1,1,0,0,0] m2   r1 +b [1,0,0,0,0] m1   r2 +a [0,0,0,0,0] m0 → record 0
 *   r3 +e [0,0,0,0,-1] m0, −c [0,0,1,0,-1] m1, left 1
 *   r4 +b −b, r5 +a −a: [0,0,1,0,-1] m1
 *   r6 +b −e [0,-1,1,0,0] m1   r7 +a −b [-1,0,1,0,0] m1
 *   r8 +c [-1,0,0,0,0] m0, −a [0,0,0,0,0] m0, left 6 → record 6
 *   r9 +d [0,0,0,-1,0] m0, −b [0,1,0,-1,0] m1, left 7
 * The bead comes in first; the window is 4 long for a moment, then the left bead leaves.
 */

const beads = ['c', 'b', 'a', 'e', 'b', 'a', 'b', 'a', 'c', 'd'];
const letters = ['a', 'b', 'c', 'd', 'e'];
const start = [1, 1, 1, 0, 0];
const zero = [0, 0, 0, 0, 0];
const owedC = [0, 0, 1, 0, -1];

const spec: ScribbleSpec = {
  itemId: 'prep-strings-find-anagram-substring-indices',
  solution: {
    approachId: 'missing-character-counter',
    label: 'Missing-character counter',
    file: 'variants/missing-character-counter.go',
  },
  title: 'Anagram Indices by a missing count',
  kicker: 'Slide a 3-bead window and keep one number: letters still missing',
  steps: [
    {
      id: 'story',
      label: 'The bead string',
      title: 'Where are a, b, c hiding?',
      tone: 'teal',
      body: [
        'A string of ten letter beads reads **c b a e b a b a c d**. Your secret word is **abc**.',
        'Find every spot where [[pink|three beads in a row]] use exactly the letters a, b and c, in any order. Report where each one starts.',
      ],
      note: 'Same letters, same counts, any order: that is an anagram. “cba” and “bac” are anagrams of “abc”.',
      scene: {
        kind: 'story',
        headline: 'Every 3-bead stretch that is a b c',
        props: [
          { icon: 'chain', label: 'Bead string', sub: 'cbaebabacd', tone: 'orange', badge: '10' },
          { icon: 'key', label: 'Secret word', sub: 'abc, any order', tone: 'purple' },
          { icon: 'flag', label: 'Start spots', sub: 'where each begins', tone: 'pink' },
        ],
        arrows: [
          { from: 1, to: 0, label: 'match', tone: 'faint', dashed: true },
          { from: 0, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'This time: also count how many letters are still missing.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Check 26 boxes, or one number?',
      tone: 'pink',
      body: [
        'The main way slides a 3-bead window and, after every step, looks at all 26 tally boxes to see whether they are all zero.',
        'This way keeps the same owed tally plus **one more number**: [[orange|missing]], how many secret letters the window still lacks. Only the boxes that change can move it, so there is no 26-box check.',
      ],
      note: 'Both are one pass over the beads. This one does a tiny, fixed amount of work per bead instead of 26 looks.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to spot an anagram window',
        cards: [
          {
            title: 'Zero tally',
            lines: ['one bead in, one bead out', 'update the owed tally', 'check all 26 boxes'],
            value: 'O(26·n)',
            tone: 'blue',
            icon: 'chain',
          },
          {
            title: 'Missing count',
            lines: ['the same owed tally', 'plus one missing counter', 'missing 0? found one'],
            value: 'O(n + m)',
            tone: 'green',
            icon: 'flag',
            wins: true,
          },
        ],
        footer: 'Here we follow the missing counter.',
      },
    },
    {
      id: 'missing',
      label: 'The missing counter',
      title: 'One number: letters still missing',
      tone: 'orange',
      body: [
        'Each box says how many of that letter the window still [[orange|owes]]. Reading abc puts 1 in a, b and c, and **missing** starts at 3.',
        'A bead coming in pays its box. Only if the box was above 0 was that letter really needed, so only then does missing go down. Leaving works the other way round.',
      ],
      note: 'A box below 0 means an extra letter. Extras never change missing.',
      scene: {
        kind: 'array',
        headline: 'Owed boxes and the missing counter',
        showIndex: false,
        rows: [
          { label: 'letter', values: letters },
          { label: 'owed', values: zero },
        ],
        frames: [
          {
            hint: 'Boxes for a to e. The other 21 letters stay 0 the whole time.',
          },
          {
            hint: 'Read abc: a, b and c each owe 1. missing = 3: the window lacks three letters.',
            values: [letters, start],
            marks: [{ row: 1, from: 0, to: 2, tone: 'orange', style: 'fill' }],
            board: [
              { label: 'secret', value: 'abc', tone: 'purple' },
              { label: 'missing', value: '3', tone: 'orange' },
            ],
          },
          {
            hint: 'Bead in: missing − 1 if its box was above 0. Bead out: + 1 if its box goes above 0.',
            marks: [{ row: 1, from: 0, to: 2, tone: 'orange', style: 'fill' }],
            board: [
              { label: 'bead in', value: 'box was > 0: −1', tone: 'blue' },
              { label: 'bead out', value: 'box now > 0: +1', tone: 'orange' },
            ],
            say: { text: 'missing 0 and 3 beads → an anagram', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'first-window',
      label: 'Fill the first window',
      title: 'The first three beads pay up',
      tone: 'blue',
      body: [
        'right walks along the beads. Each new bead pays one off its box, and every one of these three was owed, so missing falls 3, 2, 1, 0.',
        'When the window is exactly 3 beads long and missing is 0, write down left, where the window starts.',
      ],
      note: 'left stays at 0 until the window grows past 3 beads.',
      scene: {
        kind: 'array',
        headline: 'Each owed bead lowers missing',
        rows: [
          { label: 'beads', values: beads },
          { label: 'letter', values: letters, showIndex: false },
          { label: 'owed', values: start, showIndex: false },
        ],
        frames: [
          {
            hint: 'The window is empty: a, b, c each owe 1, and missing = 3.',
            board: [{ label: 'missing', value: '3', tone: 'orange' }],
          },
          {
            hint: 'Bead 0 is c: c was owed, so its box goes 1 → 0 and missing 3 → 2.',
            values: [beads, letters, [1, 1, 0, 0, 0]],
            pointers: [
              { row: 0, at: 0, label: 'left', tone: 'orange' },
              { row: 0, at: 0, label: 'right', tone: 'blue' },
            ],
            marks: [{ row: 0, from: 0, tone: 'blue', style: 'bracket' }],
            board: [{ label: 'missing', value: '2', tone: 'orange' }],
          },
          {
            hint: 'Bead 1 is b: owed, so b goes 1 → 0 and missing 2 → 1.',
            values: [beads, letters, [1, 0, 0, 0, 0]],
            pointers: [
              { row: 0, at: 0, label: 'left', tone: 'orange' },
              { row: 0, at: 1, label: 'right', tone: 'blue' },
            ],
            marks: [{ row: 0, from: 0, to: 1, tone: 'blue', style: 'bracket' }],
            board: [{ label: 'missing', value: '1', tone: 'orange' }],
          },
          {
            hint: 'Bead 2 is a: a goes 1 → 0, missing 1 → 0. Three beads, nothing missing: record 0!',
            values: [beads, letters, zero],
            pointers: [
              { row: 0, at: 0, label: 'left', tone: 'orange' },
              { row: 0, at: 2, label: 'right', tone: 'blue' },
            ],
            marks: [
              { row: 0, from: 0, to: 2, tone: 'green', style: 'bracket' },
              { row: 0, from: 0, to: 2, tone: 'green', style: 'fill' },
            ],
            board: [
              { label: 'missing', value: '0', tone: 'green' },
              { label: 'window', value: 'c b a' },
              { label: 'found', value: '[0]', tone: 'green' },
            ],
          },
        ],
      },
    },
    {
      id: 'slide',
      label: 'Slide the window',
      title: 'A bead comes in, then one leaves',
      tone: 'green',
      body: [
        'Each step, bead [[blue|right]] comes in first. For a moment the window holds 4 beads, so the bead at [[orange|left]] leaves and left moves on.',
        'Watch missing: it only moves when an owed letter arrives or a needed letter leaves. Extra letters just push their box below 0.',
      ],
      note: 'The check comes after the left bead leaves, so only 3-bead windows are ever recorded.',
      scene: {
        kind: 'array',
        headline: 'in pays its box, out takes it back',
        rows: [
          { label: 'beads', values: beads },
          { label: 'letter', values: letters, showIndex: false },
          { label: 'owed', values: zero, showIndex: false },
        ],
        frames: [
          {
            hint: 'Window c b a, nothing missing. Start 0 is already written down.',
            pointers: [
              { row: 0, at: 0, label: 'left', tone: 'orange' },
              { row: 0, at: 2, label: 'right', tone: 'blue' },
            ],
            marks: [{ row: 0, from: 0, to: 2, tone: 'teal', style: 'bracket' }],
            board: [
              { label: 'missing', value: '0' },
              { label: 'window', value: 'c b a' },
              { label: 'found', value: '[0]', tone: 'green' },
            ],
          },
          {
            hint: 'right = 3: e comes in. e was not owed (0 → −1), so missing stays 0.',
            values: [beads, letters, [0, 0, 0, 0, -1]],
            pointers: [
              { row: 0, at: 0, label: 'left', tone: 'orange' },
              { row: 0, at: 3, label: 'right', tone: 'blue' },
            ],
            marks: [
              { row: 0, from: 0, to: 3, tone: 'teal', style: 'bracket' },
              { row: 2, from: 4, tone: 'blue', style: 'ring' },
            ],
            board: [
              { label: 'missing', value: '0' },
              { label: 'window', value: 'c b a e' },
              { label: 'found', value: '[0]' },
            ],
          },
          {
            hint: 'Four beads is one too many: c leaves. Its box 0 → 1 is owed again: missing 1.',
            values: [beads, letters, owedC],
            pointers: [
              { row: 0, at: 1, label: 'left', tone: 'orange' },
              { row: 0, at: 3, label: 'right', tone: 'blue' },
            ],
            marks: [
              { row: 0, from: 0, tone: 'faint', style: 'cross' },
              { row: 0, from: 1, to: 3, tone: 'teal', style: 'bracket' },
              { row: 2, from: 2, tone: 'orange', style: 'ring' },
            ],
            board: [
              { label: 'missing', value: '1', tone: 'orange' },
              { label: 'window', value: 'b a e' },
              { label: 'found', value: '[0]' },
            ],
          },
          {
            hint: 'right = 4: b in, b out. b’s box dips to −1 and comes back to 0. missing stays 1.',
            pointers: [
              { row: 0, at: 2, label: 'left', tone: 'orange' },
              { row: 0, at: 4, label: 'right', tone: 'blue' },
            ],
            marks: [{ row: 0, from: 2, to: 4, tone: 'teal', style: 'bracket' }],
            board: [
              { label: 'missing', value: '1' },
              { label: 'window', value: 'a e b' },
              { label: 'found', value: '[0]' },
            ],
          },
          {
            hint: 'right = 5: a in, a out. No change: c is still owed, so missing stays 1.',
            pointers: [
              { row: 0, at: 3, label: 'left', tone: 'orange' },
              { row: 0, at: 5, label: 'right', tone: 'blue' },
            ],
            marks: [
              { row: 0, from: 3, to: 5, tone: 'teal', style: 'bracket' },
              { row: 2, from: 2, tone: 'orange', style: 'ring' },
            ],
            board: [
              { label: 'missing', value: '1' },
              { label: 'window', value: 'e b a' },
              { label: 'found', value: '[0]' },
            ],
          },
          {
            hint: 'right = 6: b in (b → −1), e out (e → 0). Neither was owed: missing stays 1.',
            values: [beads, letters, [0, -1, 1, 0, 0]],
            pointers: [
              { row: 0, at: 4, label: 'left', tone: 'orange' },
              { row: 0, at: 6, label: 'right', tone: 'blue' },
            ],
            marks: [{ row: 0, from: 4, to: 6, tone: 'teal', style: 'bracket' }],
            board: [
              { label: 'missing', value: '1' },
              { label: 'window', value: 'b a b' },
              { label: 'found', value: '[0]' },
            ],
          },
          {
            hint: 'right = 7: a in (a → −1), b out (b → 0). missing still 1.',
            values: [beads, letters, [-1, 0, 1, 0, 0]],
            pointers: [
              { row: 0, at: 5, label: 'left', tone: 'orange' },
              { row: 0, at: 7, label: 'right', tone: 'blue' },
            ],
            marks: [{ row: 0, from: 5, to: 7, tone: 'teal', style: 'bracket' }],
            board: [
              { label: 'missing', value: '1' },
              { label: 'window', value: 'a b a' },
              { label: 'found', value: '[0]' },
            ],
          },
          {
            hint: 'right = 8: c comes in. c was owed (1 → 0), so missing drops to 0.',
            values: [beads, letters, [-1, 0, 0, 0, 0]],
            pointers: [
              { row: 0, at: 5, label: 'left', tone: 'orange' },
              { row: 0, at: 8, label: 'right', tone: 'blue' },
            ],
            marks: [
              { row: 0, from: 5, to: 8, tone: 'teal', style: 'bracket' },
              { row: 2, from: 2, tone: 'green', style: 'ring' },
            ],
            board: [
              { label: 'missing', value: '0', tone: 'green' },
              { label: 'window', value: 'a b a c' },
              { label: 'found', value: '[0]' },
            ],
          },
          {
            hint: 'a leaves (−1 → 0, it was an extra). 3 beads and missing 0: record 6!',
            values: [beads, letters, zero],
            pointers: [
              { row: 0, at: 6, label: 'left', tone: 'orange' },
              { row: 0, at: 8, label: 'right', tone: 'blue' },
            ],
            marks: [
              { row: 0, from: 5, tone: 'faint', style: 'cross' },
              { row: 0, from: 6, to: 8, tone: 'green', style: 'bracket' },
              { row: 0, from: 6, to: 8, tone: 'green', style: 'fill' },
              { row: 2, from: 0, to: 4, tone: 'green', style: 'fill' },
            ],
            board: [
              { label: 'missing', value: '0', tone: 'green' },
              { label: 'window', value: 'b a c' },
              { label: 'found', value: '[0, 6]', tone: 'green' },
            ],
          },
          {
            hint: 'right = 9: d comes in (0 → −1). Not owed: missing stays 0, but that is 4 beads.',
            values: [beads, letters, [0, 0, 0, -1, 0]],
            pointers: [
              { row: 0, at: 6, label: 'left', tone: 'orange' },
              { row: 0, at: 9, label: 'right', tone: 'blue' },
            ],
            marks: [
              { row: 0, from: 6, to: 9, tone: 'teal', style: 'bracket' },
              { row: 2, from: 3, tone: 'blue', style: 'ring' },
            ],
            board: [
              { label: 'missing', value: '0' },
              { label: 'window', value: 'b a c d' },
              { label: 'found', value: '[0, 6]' },
            ],
          },
          {
            hint: 'b leaves: its box 0 → 1, owed again. missing = 1, so no record. That was the last bead.',
            values: [beads, letters, [0, 1, 0, -1, 0]],
            pointers: [
              { row: 0, at: 7, label: 'left', tone: 'orange' },
              { row: 0, at: 9, label: 'right', tone: 'blue' },
            ],
            marks: [
              { row: 0, from: 6, tone: 'faint', style: 'cross' },
              { row: 0, from: 7, to: 9, tone: 'teal', style: 'bracket' },
              { row: 2, from: 1, tone: 'orange', style: 'ring' },
            ],
            board: [
              { label: 'missing', value: '1', tone: 'orange' },
              { label: 'window', value: 'a c d' },
              { label: 'found', value: '[0, 6]', tone: 'green' },
            ],
            say: { text: 'return [0, 6]', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'why-length',
      label: 'Why 3 beads exactly',
      title: 'Nothing missing is not always enough',
      tone: 'purple',
      body: [
        'missing only counts letters the window **lacks**. An extra letter, like the d, never changes it.',
        'So the 4-bead window b a c d has missing 0, yet it is no anagram. That is why the code records only when the window is [[green|exactly 3]] beads long: then nothing missing means nothing extra either.',
      ],
      note: 'Three owed letters, three beads, none missing: there is no room left for an extra bead.',
      scene: {
        kind: 'cards',
        headline: 'missing is 0 in both windows',
        cards: [
          {
            title: 'b a c d',
            lines: ['4 beads, missing 0', 'a, b, c and an extra d', 'not an anagram'],
            value: 'skip',
            tone: 'red',
          },
          {
            title: 'b a c',
            lines: ['3 beads, missing 0', 'exactly a, b and c', 'an anagram'],
            value: 'record 6',
            tone: 'green',
            wins: true,
          },
        ],
        footer: 'right − left + 1 == 3 and missing == 0: both must hold.',
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Two hiding spots',
      tone: 'pink',
      body: [
        'missing was 0 in a 3-bead window twice: at start [[green|0]] (c b a) and at start [[green|6]] (b a c).',
        'Both are a, b, c shuffled. The answer comes out in increasing order, because the window slides left to right.',
      ],
      note: 'Answer: [0, 6].',
      scene: {
        kind: 'array',
        headline: 'c b a at 0, b a c at 6',
        rows: [{ label: 'beads', values: beads }],
        frames: [
          {
            hint: 'Beads 0–2 and beads 6–8 are the two anagrams of abc.',
            marks: [
              { from: 0, to: 2, tone: 'green', style: 'bracket' },
              { from: 0, to: 2, tone: 'green', style: 'fill' },
              { from: 6, to: 8, tone: 'green', style: 'bracket' },
              { from: 6, to: 8, tone: 'green', style: 'fill' },
            ],
            pointers: [
              { at: 0, label: 'start', tone: 'green' },
              { at: 6, label: 'start', tone: 'green' },
            ],
            board: [{ label: 'answer', value: '[0, 6]', tone: 'green' }],
            say: { text: 'nothing missing, nothing extra ✓', tone: 'green' },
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
        'needed is the owed tally, missing the one extra number. right brings a bead in; when the window passes len(p), the bead at left goes out and left moves on.',
      ],
      note: 'needed[character] > 0 is asked before paying a bead and after giving one back: that is where missing moves.',
      scene: {
        kind: 'code',
        code: "func findAnagramSubstringIndices(s, p string) []int {\n\tif len(p) > len(s) {\n\t\treturn []int{}\n\t}\n\tneeded := [26]int{}\n\tfor index := 0; index < len(p); index++ {\n\t\tneeded[p[index]-'a']++\n\t}\n\tmissing := len(p)\n\tleft := 0\n\tresult := make([]int, 0)\n\tfor right := 0; right < len(s); right++ {\n\t\tcharacter := s[right] - 'a'\n\t\tif needed[character] > 0 {\n\t\t\tmissing--\n\t\t}\n\t\tneeded[character]--\n\t\tif right-left+1 > len(p) {\n\t\t\tcharacter = s[left] - 'a'\n\t\t\tneeded[character]++\n\t\t\tif needed[character] > 0 {\n\t\t\t\tmissing++\n\t\t\t}\n\t\t\tleft++\n\t\t}\n\t\tif right-left+1 == len(p) && missing == 0 {\n\t\t\tresult = append(result, left)\n\t\t}\n\t}\n\treturn result\n}\n",
        notes: [
          {
            match: 'if len(p) > len(s)',
            note: 'word longer than the string: none',
            tone: 'purple',
            role: 'guard',
            why: 'A window of len(p) beads cannot fit, so there are no starts to report.',
          },
          {
            match: 'return []int{}',
            note: 'empty answer',
            tone: 'purple',
            role: 'result',
            why: 'An empty list, not nil, so the caller always gets a list.',
          },
          {
            match: 'needed := [26]int{}',
            note: 'one box per letter',
            tone: 'orange',
            role: 'setup',
            why: 'One array holds what is still owed, so there is no second window count to compare against.',
          },
          {
            match: 'for index := 0; index < len(p); index++',
            note: 'read the secret word',
            tone: 'orange',
            role: 'loop',
            why: 'Each letter of abc puts one owed letter in its box.',
          },
          {
            match: "needed[p[index]-'a']++",
            note: 'the secret word: each letter owed',
            tone: 'orange',
            role: 'store',
            why: 'needed starts as [1,1,1,0,0]: one a, one b, one c owed.',
          },
          {
            match: 'missing := len(p)',
            note: 'all 3 letters still missing',
            tone: 'orange',
            role: 'setup',
            why: 'One number sums up the boxes: when it hits 0 the window is an anagram, with no 26-box compare.',
          },
          {
            match: 'left := 0',
            note: 'the window’s left end',
            tone: 'purple',
            role: 'setup',
            why: 'The window is s[left..right]; left only moves when the window gets too long.',
          },
          {
            match: 'result := make([]int, 0)',
            note: 'the starting spots found',
            tone: 'green',
            role: 'setup',
            why: 'Collects each left end where the window is an anagram: 0 and 6.',
          },
          {
            match: 'for right := 0; right < len(s); right++',
            note: 'a new bead joins on the right',
            tone: 'blue',
            role: 'loop',
            why: 'Each step adds one bead first; the window is fixed up after, so every bead is touched at most twice.',
          },
          {
            match: "character := s[right] - 'a'",
            note: 'which box the new bead uses',
            tone: 'blue',
            role: 'setup',
            why: 'Turns the letter into a box number: a → 0 … z → 25.',
          },
          {
            match: 'if needed[character] > 0',
            note: 'owed? then one less is missing',
            tone: 'blue',
            role: 'compare',
            why: 'Only a letter the word still owes shrinks missing. An extra e just pushes its box below 0.',
          },
          {
            match: 'missing--',
            note: 'one owed letter paid',
            tone: 'blue',
            role: 'update',
            why: 'After c, b, a come in, missing goes 3 → 2 → 1 → 0.',
          },
          {
            match: 'needed[character]--',
            note: 'the new bead pays its box',
            tone: 'blue',
            role: 'update',
            why: 'Always paid, even if not owed: a box below 0 means the window holds a spare of that letter.',
          },
          {
            match: 'if right-left+1 > len(p)',
            note: '4 beads: the left one must leave',
            tone: 'purple',
            role: 'compare',
            why: 'The bead came in first, so for a moment the window is one too long and must drop its left bead.',
          },
          {
            match: "character = s[left] - 'a'",
            note: 'the leaving bead’s box',
            tone: 'purple',
            role: 'setup',
            why: 'The same box lookup, now for the bead on the left end.',
          },
          {
            match: 'needed[character]++',
            note: 'the left bead takes its letter back',
            tone: 'orange',
            role: 'update',
            why: 'Undoes what it paid when it came in, so the boxes always describe the current window.',
          },
          {
            match: 'if needed[character] > 0',
            note: 'owed again? one more is missing',
            tone: 'orange',
            role: 'compare',
            why: 'If the box goes back above 0, the window lost a letter it needed: when c leaves at r3, missing goes 0 → 1.',
          },
          {
            match: 'missing++',
            note: 'one letter missing again',
            tone: 'orange',
            role: 'update',
            why: 'A spare letter leaving (box back to 0) costs nothing; only a needed one bumps missing.',
          },
          {
            match: 'left++',
            note: 'the window slides right',
            tone: 'purple',
            role: 'move',
            why: 'The left end moves so the window is back to exactly len(p) beads.',
          },
          {
            match: 'if right-left+1 == len(p) && missing == 0',
            note: '3 beads, nothing missing: record',
            tone: 'green',
            role: 'compare',
            why: 'Full window and no letter owed means an anagram of abc starts here.',
          },
          {
            match: 'result = append(result, left)',
            note: 'record this start',
            tone: 'green',
            role: 'push',
            why: 'The window’s left end is the answer spot: 0 at r2, 6 at r8.',
          },
          {
            match: 'return result',
            note: 'the starts: 0 and 6',
            tone: 'green',
            role: 'result',
            why: 'Every start of an anagram of abc in cbaebabacd.',
          },
        ],
        cost: {
          time: 'each bead comes in once and leaves once → O(n + m)',
          space: '26 owed boxes plus the answer list → O(r)',
        },
      },
    },
  ],
};

export default spec;
