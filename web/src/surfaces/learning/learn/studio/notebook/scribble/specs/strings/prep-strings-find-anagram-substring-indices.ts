import type { ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: s = "cbaebabacd", p = "abc" → [0, 6].
 * Trace from the catalog solution (diff for a..e; the other 21 boxes stay 0):
 *   start [1,1,1,0,0]
 *   i0 +c [1,1,0,0,0]   i1 +b [1,0,0,0,0]   i2 +a [0,0,0,0,0] ✓ → 0
 *   i3 +e −c [0,0,1,0,-1]   i4 +b −b same   i5 +a −a same
 *   i6 +b −e [0,-1,1,0,0]   i7 +a −b [-1,0,1,0,0]
 *   i8 +c −a [0,0,0,0,0] ✓ → 6   i9 +d −b [0,1,0,-1,0]
 */

const beads = ['c', 'b', 'a', 'e', 'b', 'a', 'b', 'a', 'c', 'd'];
const letters = ['a', 'b', 'c', 'd', 'e'];
const start = [1, 1, 1, 0, 0];
const zero = [0, 0, 0, 0, 0];
const after3 = [0, 0, 1, 0, -1];

const spec: ScribbleSpec = {
  itemId: 'prep-strings-find-anagram-substring-indices',
  title: 'How Find Anagram Indices works',
  kicker: 'A string of beads, a 3-bead window, and a tally that hits zero',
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
        footer: 'Stretches may overlap. Report the start of each one.',
      },
    },
    {
      id: 'two-ways',
      label: 'Two ways to look',
      title: 'Check each stretch from scratch?',
      tone: 'pink',
      body: [
        'The obvious way: take every 3-bead stretch, sort its letters, and see if you get **abc**. Ten beads give 8 stretches, and each is sorted from scratch.',
        'But two neighbouring stretches share most of their beads. Slide a [[green|window]] instead: one bead comes in, one bead goes out.',
      ],
      note: 'With a long secret word the saving is huge: the window touches just 2 beads per step, however long it is.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to test the stretches',
        cards: [
          {
            title: 'Sort each one',
            lines: ['8 stretches of 3 beads', 'sort each, compare to abc', 'redo shared beads'],
            value: 'slow',
            tone: 'red',
            icon: 'magnifier',
          },
          {
            title: 'Slide a window',
            lines: ['one bead in, one bead out', 'update a small tally', 'all zero? found one'],
            value: '1 pass',
            tone: 'green',
            icon: 'chain',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'tally',
      label: 'The owed tally',
      title: 'A tally of letters still owed',
      tone: 'orange',
      body: [
        'Keep a [[orange|diff]] tally with a box per letter. Start by adding one for every letter of the secret word: a, b and c each owe 1.',
        'Every bead inside the window **pays** one off its letter. When every box is 0, the window holds exactly a, b, c.',
      ],
      note: 'A positive box means the window is missing that letter. A negative box means it has one too many.',
      scene: {
        kind: 'array',
        headline: 'diff = secret letters − window letters',
        showIndex: false,
        rows: [
          { label: 'letter', values: letters },
          { label: 'diff', values: zero },
        ],
        frames: [
          {
            hint: 'Boxes for a to e (the other 21 letters stay 0 the whole time).',
          },
          {
            hint: 'Read the secret word abc: a, b and c each get +1.',
            values: [letters, start],
            marks: [{ row: 1, from: 0, to: 2, tone: 'orange', style: 'fill' }],
            board: [{ label: 'secret', value: 'abc', tone: 'purple' }],
            say: { text: 'the window owes one a, one b, one c', tone: 'orange' },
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
        'Bead by bead, the window grows to three. Each bead takes one off its letter’s box.',
        'Only once the window is three beads long (i ≥ 2) do we check for all zeros.',
      ],
      note: 'In the code, i is the newest bead. The window is i − 2 … i.',
      scene: {
        kind: 'array',
        headline: 'Each bead in the window pays one off',
        rows: [
          { label: 'beads', values: beads },
          { label: 'letter', values: letters, showIndex: false },
          { label: 'diff', values: start, showIndex: false },
        ],
        frames: [
          {
            hint: 'The window is empty: a, b, c each still owe 1.',
          },
          {
            hint: 'Bead 0 is c: c’s box 1 → 0. Only one bead so far, no check yet.',
            values: [beads, letters, [1, 1, 0, 0, 0]],
            pointers: [{ row: 0, at: 0, label: 'i', tone: 'blue' }],
            marks: [{ row: 0, from: 0, tone: 'blue', style: 'bracket' }],
          },
          {
            hint: 'Bead 1 is b: b’s box 1 → 0. Two beads, still no check.',
            values: [beads, letters, [1, 0, 0, 0, 0]],
            pointers: [{ row: 0, at: 1, label: 'i', tone: 'blue' }],
            marks: [{ row: 0, from: 0, to: 1, tone: 'blue', style: 'bracket' }],
          },
          {
            hint: 'Bead 2 is a: a’s box 1 → 0. Three beads, every box is 0 — start 0 is a hit!',
            values: [beads, letters, zero],
            pointers: [{ row: 0, at: 2, label: 'i', tone: 'blue' }],
            marks: [
              { row: 0, from: 0, to: 2, tone: 'green', style: 'bracket' },
              { row: 0, from: 0, to: 2, tone: 'green', style: 'fill' },
              { row: 2, from: 0, to: 4, tone: 'green', style: 'fill' },
            ],
            board: [
              { label: 'window', value: 'c b a' },
              { label: 'all zero?', value: 'yes', tone: 'green' },
              { label: 'found', value: '[0]', tone: 'green' },
            ],
          },
        ],
      },
    },
    {
      id: 'slide',
      label: 'Slide the window',
      title: 'One bead in, one bead out',
      tone: 'green',
      body: [
        'Now each step, the new bead [[blue|comes in]] (its box −1) and the bead three spots back [[orange|drops out]] (its box +1).',
        'After each step, look at the tally. All zeros? Write down the window’s start, i − 2.',
      ],
      note: 'The bead that drops out gives its letter back, so its box goes up again.',
      scene: {
        kind: 'array',
        headline: 'in: −1 on its box, out: +1 on its box',
        rows: [
          { label: 'beads', values: beads },
          { label: 'letter', values: letters, showIndex: false },
          { label: 'diff', values: zero, showIndex: false },
        ],
        frames: [
          {
            hint: 'Window c b a, tally all zero. Start 0 is already written down.',
            pointers: [{ row: 0, at: 2, label: 'i', tone: 'blue' }],
            marks: [{ row: 0, from: 0, to: 2, tone: 'teal', style: 'bracket' }],
            board: [{ label: 'found', value: '[0]', tone: 'green' }],
          },
          {
            hint: 'i = 3: e comes in (e −1), c drops out (c +1). Not all zero.',
            values: [beads, letters, after3],
            pointers: [
              { row: 0, at: 3, label: 'in', tone: 'blue' },
              { row: 0, at: 0, label: 'out', tone: 'orange' },
            ],
            marks: [{ row: 0, from: 1, to: 3, tone: 'teal', style: 'bracket' }],
            board: [
              { label: 'window', value: 'b a e' },
              { label: 'all zero?', value: 'no', tone: 'red' },
              { label: 'found', value: '[0]' },
            ],
          },
          {
            hint: 'i = 4: b in, b out. The same letter swaps, so the tally does not change.',
            pointers: [
              { row: 0, at: 4, label: 'in', tone: 'blue' },
              { row: 0, at: 1, label: 'out', tone: 'orange' },
            ],
            marks: [{ row: 0, from: 2, to: 4, tone: 'teal', style: 'bracket' }],
            board: [
              { label: 'window', value: 'a e b' },
              { label: 'all zero?', value: 'no', tone: 'red' },
              { label: 'found', value: '[0]' },
            ],
          },
          {
            hint: 'i = 5: a in, a out. No change again: still owe a c, still one e too many.',
            pointers: [
              { row: 0, at: 5, label: 'in', tone: 'blue' },
              { row: 0, at: 2, label: 'out', tone: 'orange' },
            ],
            marks: [
              { row: 0, from: 3, to: 5, tone: 'teal', style: 'bracket' },
              { row: 2, from: 2, tone: 'orange', style: 'ring' },
              { row: 2, from: 4, tone: 'orange', style: 'ring' },
            ],
            board: [
              { label: 'window', value: 'e b a' },
              { label: 'all zero?', value: 'no', tone: 'red' },
              { label: 'found', value: '[0]' },
            ],
          },
          {
            hint: 'i = 6: b in (b −1), e out (e +1). Now one b too many, and a c still owed.',
            values: [beads, letters, [0, -1, 1, 0, 0]],
            pointers: [
              { row: 0, at: 6, label: 'in', tone: 'blue' },
              { row: 0, at: 3, label: 'out', tone: 'orange' },
            ],
            marks: [{ row: 0, from: 4, to: 6, tone: 'teal', style: 'bracket' }],
            board: [
              { label: 'window', value: 'b a b' },
              { label: 'all zero?', value: 'no', tone: 'red' },
              { label: 'found', value: '[0]' },
            ],
          },
          {
            hint: 'i = 7: a in (a −1), b out (b +1). Now one a too many.',
            values: [beads, letters, [-1, 0, 1, 0, 0]],
            pointers: [
              { row: 0, at: 7, label: 'in', tone: 'blue' },
              { row: 0, at: 4, label: 'out', tone: 'orange' },
            ],
            marks: [{ row: 0, from: 5, to: 7, tone: 'teal', style: 'bracket' }],
            board: [
              { label: 'window', value: 'a b a' },
              { label: 'all zero?', value: 'no', tone: 'red' },
              { label: 'found', value: '[0]' },
            ],
          },
          {
            hint: 'i = 8: c in (c −1), a out (a +1). Every box is 0 — start 8 − 2 = 6 is a hit!',
            values: [beads, letters, zero],
            pointers: [
              { row: 0, at: 8, label: 'in', tone: 'blue' },
              { row: 0, at: 5, label: 'out', tone: 'orange' },
            ],
            marks: [
              { row: 0, from: 6, to: 8, tone: 'green', style: 'bracket' },
              { row: 0, from: 6, to: 8, tone: 'green', style: 'fill' },
              { row: 2, from: 0, to: 4, tone: 'green', style: 'fill' },
            ],
            board: [
              { label: 'window', value: 'b a c' },
              { label: 'all zero?', value: 'yes', tone: 'green' },
              { label: 'found', value: '[0, 6]', tone: 'green' },
            ],
          },
          {
            hint: 'i = 9: d in (d −1), b out (b +1). Not all zero. That was the last bead.',
            values: [beads, letters, [0, 1, 0, -1, 0]],
            pointers: [
              { row: 0, at: 9, label: 'in', tone: 'blue' },
              { row: 0, at: 6, label: 'out', tone: 'orange' },
            ],
            marks: [{ row: 0, from: 7, to: 9, tone: 'teal', style: 'bracket' }],
            board: [
              { label: 'window', value: 'a c d' },
              { label: 'all zero?', value: 'no', tone: 'red' },
              { label: 'found', value: '[0, 6]', tone: 'green' },
            ],
            say: { text: 'return [0, 6]', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Two hiding spots',
      tone: 'pink',
      body: [
        'The window was all zeros twice: at start [[green|0]] (c b a) and at start [[green|6]] (b a c).',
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
            say: { text: 'same letters, any order ✓', tone: 'green' },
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
        'diff is the owed tally with 26 boxes. In the main loop, s[i] comes in and s[i-len(p)] drops out. The inner loop checks for all zeros.',
      ],
      note: 'The all-zero check looks at 26 boxes, a fixed amount, so each step is still quick.',
      scene: {
        kind: 'code',
        code: "func findAnagramSubstringIndices(s, p string) []int {\n\tif len(p) > len(s) {\n\t\treturn []int{}\n\t}\n\tdiff := make([]int, 26)\n\tfor i := 0; i < len(p); i++ {\n\t\tdiff[p[i]-'a']++\n\t}\n\tout := []int{}\n\tfor i := 0; i < len(s); i++ {\n\t\tdiff[s[i]-'a']--\n\t\tif i >= len(p) {\n\t\t\tdiff[s[i-len(p)]-'a']++\n\t\t}\n\t\tif i >= len(p)-1 {\n\t\t\tok := true\n\t\t\tfor _, d := range diff {\n\t\t\t\tif d != 0 {\n\t\t\t\t\tok = false\n\t\t\t\t\tbreak\n\t\t\t\t}\n\t\t\t}\n\t\t\tif ok {\n\t\t\t\tout = append(out, i-len(p)+1)\n\t\t\t}\n\t\t}\n\t}\n\treturn out\n}\n",
        notes: [
          {
            match: 'if len(p) > len(s) {',
            note: 'secret word longer than the beads?',
            tone: 'red',
            role: 'guard',
            why: 'A window as long as p cannot fit inside s at all, so there is nothing to find.',
          },
          {
            match: 'return []int{}',
            note: 'no spot can fit: empty answer',
            tone: 'red',
            role: 'result',
            why: 'An empty list says "no hiding spots" without running the slide.',
          },
          {
            match: 'diff := make([]int, 26)',
            note: 'the owed tally: one box per letter',
            tone: 'orange',
            role: 'setup',
            why: 'One box per letter a to z; when all are 0 the window holds exactly the secret letters.',
          },
          {
            match: 'for i := 0; i < len(p); i++ {',
            note: 'read the secret word abc',
            tone: 'orange',
            role: 'loop',
            why: 'Every letter of p must be owed before the window starts paying.',
          },
          {
            match: "diff[p[i]-'a']++",
            note: 'the secret word: each letter owed once',
            tone: 'orange',
            role: 'update',
            why: 'a, b and c each start owing 1: the tally reads [1,1,1,0,0].',
          },
          {
            match: 'out := []int{}',
            note: 'the list of start spots',
            tone: 'green',
            role: 'setup',
            why: 'Start spots are appended as the window slides left to right, so they come out sorted.',
          },
          {
            match: 'for i := 0; i < len(s); i++ {',
            note: 'bead i joins the window',
            tone: 'blue',
            role: 'loop',
            why: 'i is the newest bead; the window is the 3 beads ending at i.',
          },
          {
            match: "diff[s[i]-'a']--",
            note: 'new bead comes in: pays one off',
            tone: 'blue',
            role: 'update',
            why: "The bead inside the window pays its letter's box down by one.",
          },
          {
            match: 'if i >= len(p) {',
            note: 'window too long? drop the oldest',
            tone: 'orange',
            role: 'branch',
            why: 'From i = 3 on, the bead 3 spots back has left the window and must be taken out.',
          },
          {
            match: "diff[s[i-len(p)]-'a']++",
            note: 'old bead drops out: owed again',
            tone: 'orange',
            role: 'update',
            why: 'The bead that left gives its letter back, so its box goes up again.',
          },
          {
            match: 'if i >= len(p)-1 {',
            note: 'window is full: time to check',
            tone: 'teal',
            role: 'branch',
            why: 'Only a window of exactly 3 beads can be an anagram, so we wait until i reaches 2.',
          },
          {
            match: 'ok := true',
            note: 'hope this window is an anagram',
            tone: 'green',
            role: 'setup',
            why: 'We assume a match and look for any box that proves otherwise.',
          },
          {
            match: 'for _, d := range diff {',
            note: 'look at all 26 boxes',
            tone: 'teal',
            role: 'loop',
            why: '26 boxes is a fixed amount, so this check stays quick however long s is.',
          },
          {
            match: 'if d != 0 {',
            note: 'any box not zero? not an anagram',
            tone: 'red',
            role: 'compare',
            why: 'A positive box is a missing letter, a negative box an extra one; either spoils the match.',
          },
          {
            match: 'ok = false',
            note: 'this window does not match',
            tone: 'red',
            role: 'update',
            why: 'Windows like a e b land here and are not written down.',
          },
          {
            match: 'break',
            note: 'stop checking boxes',
            tone: 'red',
            role: 'guard',
            why: 'One bad box already decides the window, so the rest need not be read.',
          },
          {
            match: 'if ok {',
            note: 'every box was zero?',
            tone: 'green',
            role: 'branch',
            why: 'All zeros means the window holds exactly a, b, c in some order.',
          },
          {
            match: 'out = append(out, i-len(p)+1)',
            note: 'all zero: write down the start',
            tone: 'green',
            role: 'push',
            why: "i is the window's last bead, so its start is i − 2: here 0 and 6.",
          },
          {
            match: 'return out',
            note: 'the hiding spots: [0, 6]',
            tone: 'pink',
            role: 'result',
            why: 'c b a at 0 and b a c at 6 were the only all-zero windows.',
          },
        ],
        cost: {
          time: 'each bead: one in, one out, 26-box check → O(26 · n) = O(n)',
          space: '26 tally boxes → O(1) besides the answer',
        },
      },
    },
  ],
};

export default spec;
