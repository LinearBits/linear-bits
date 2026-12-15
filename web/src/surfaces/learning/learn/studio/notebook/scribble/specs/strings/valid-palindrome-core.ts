import type { ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: s = "Taco cat!" → true (letters only, lowercased: "tacocat").
 * Trace from the catalog solution (␣ is the space):
 *   l=0 r=8: r skips '!' → r=7. compare T/t ✓ → l=1 r=6.
 *   compare a/a ✓ → l=2 r=5. compare c/c ✓ → l=3 r=4.
 *   r skips ' ' → r=3. compare o/o (same box) ✓ → l=4 r=2. l < r fails → true.
 *   toLower('T') = 84 − 65 + 97 = 116 = 't'.
 */

const sign = ['T', 'a', 'c', 'o', '␣', 'c', 'a', 't', '!'];
const seen = ['t', 'a', 'c', 'o', '', 'c', 'a', 't', ''];

const spec: ScribbleSpec = {
  itemId: 'valid-palindrome-core',
  title: 'How Valid Palindrome works',
  kicker: 'A shop sign, two fingers, and the junk they both step over',
  steps: [
    {
      id: 'story',
      label: 'The shop sign',
      title: 'Does the sign read the same backwards?',
      tone: 'teal',
      body: [
        'A food truck has a sign that says **Taco cat!** Its owner claims the sign reads the same forwards and backwards.',
        'The rules: ignore spaces and punctuation, and treat a capital [[pink|T]] the same as a small [[pink|t]]. Only letters and digits count. Is the owner right?',
      ],
      note: 'A word that reads the same both ways is a palindrome, like “level” or “noon”.',
      scene: {
        kind: 'story',
        headline: 'Same forwards and backwards?',
        props: [
          { icon: 'car', label: 'Food truck sign', sub: 'Taco cat!', tone: 'orange' },
          { icon: 'magnifier', label: 'Skip the junk', sub: 'spaces, ! and caps', tone: 'blue' },
          { icon: 'trophy', label: 'Palindrome?', sub: 'true or false', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'Letters and digits count. Everything else is invisible.',
      },
    },
    {
      id: 'three-ways',
      label: 'Three ways to check',
      title: 'Flip it, copy it, or use two fingers?',
      tone: 'pink',
      body: [
        'Flipping the raw sign gives **!tac ocaT**. That looks nothing like the sign, because the junk and the capital T moved too. Wrong.',
        'Cleaning a copy first (tacocat) and flipping it works, but it builds two new strings. Two [[green|fingers]] walking in from the ends need no copy at all.',
      ],
      note: 'All three read the sign about once. The fingers win on memory: they need just two numbers.',
      scene: {
        kind: 'cards',
        headline: 'Three ways to test the sign',
        cards: [
          {
            title: 'Flip raw',
            lines: ['!tac ocaT', 'junk moves too', 'says no: wrong'],
            value: 'wrong',
            tone: 'red',
            icon: 'letters',
          },
          {
            title: 'Clean copy',
            lines: ['tacocat, flipped', 'works fine', 'but extra copies'],
            value: 'memory',
            tone: 'orange',
            icon: 'scroll',
          },
          {
            title: 'Two fingers',
            lines: ['one at each end', 'skip junk, check', 'no copy at all'],
            value: 'best',
            tone: 'green',
            icon: 'magnifier',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'what-counts',
      label: 'What the fingers see',
      title: 'Junk is invisible, capitals shrink',
      tone: 'orange',
      body: [
        'The fingers look at the sign box by box. A space or a **!** is junk: they step right over it.',
        'A capital letter is seen as its small letter. So the fingers really read [[green|t a c o c a t]].',
      ],
      note: 'isAlnum says “letter or digit?”. toLower turns A–Z into a–z and leaves the rest alone.',
      scene: {
        kind: 'array',
        headline: 'The sign, as the fingers see it',
        rows: [
          { label: 'sign', values: sign },
          { label: 'seen as', values: ['', '', '', '', '', '', '', '', ''], showIndex: false },
        ],
        frames: [
          {
            hint: 'Nine boxes on the sign: 7 letters, a space (␣) and a !',
          },
          {
            hint: 'Box 4 (space) and box 8 (!) are junk. The capital T is seen as t.',
            values: [sign, seen],
            marks: [
              { row: 0, from: 4, tone: 'faint', style: 'cross' },
              { row: 0, from: 8, tone: 'faint', style: 'cross' },
              { row: 0, from: 0, tone: 'pink', style: 'ring' },
              { row: 1, from: 0, tone: 'pink', style: 'fill' },
            ],
            links: [{ from: [0, 0], to: [1, 0], tone: 'pink', label: 'lower' }],
            say: { text: 'the fingers read: t a c o c a t', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'lowercase',
      label: 'Shrinking a capital',
      title: 'How T becomes t',
      tone: 'purple',
      body: [
        'Inside the computer every letter is a number. **A** is 65 and **a** is 97. The capitals A–Z sit in a row, and so do the small letters a–z.',
        'So to shrink a capital: take its distance from A, and add it to a. For T: 84 − 65 + 97 = [[purple|116]], which is t.',
      ],
      note: 'Anything that is not A–Z (small letters, digits) is handed back unchanged.',
      scene: {
        kind: 'array',
        headline: 'Same spot in the row, other alphabet',
        showIndex: false,
        rows: [
          { label: 'capital', values: ['A', 'T', 'Z'] },
          { label: 'code', values: [65, 84, 90] },
          { label: 'small', values: [97, 116, 122] },
        ],
        frames: [
          {
            hint: 'T is 84. Its distance from A is 84 − 65 = 19. Add that to a: 97 + 19 = 116 = t.',
            marks: [
              { row: 0, from: 1, tone: 'purple', style: 'ring' },
              { row: 2, from: 1, tone: 'purple', style: 'fill' },
            ],
            links: [{ from: [1, 1], to: [2, 1], tone: 'purple', label: '+32' }],
            board: [
              { label: 'T', value: '84', tone: 'purple' },
              { label: 'toLower', value: '84 − 65 + 97', tone: 'purple' },
              { label: 'gives', value: '116 = t', tone: 'green' },
            ],
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Fingers walk in',
      title: 'Two fingers march to the middle',
      tone: 'green',
      body: [
        'Finger [[blue|l]] starts on the left, finger [[orange|r]] on the right. Each first steps over any junk.',
        'Then they compare their two letters, lowercased. Same? Both step one box inward. Different? Stop: **false**.',
      ],
      note: 'The two finger numbers are all the memory this needs.',
      scene: {
        kind: 'array',
        headline: 'Compare the outside pair, then step in',
        rows: [{ label: 'sign', values: sign }],
        frames: [
          {
            hint: 'l starts at box 0, r at box 8.',
            pointers: [
              { at: 0, label: 'l', tone: 'blue' },
              { at: 8, label: 'r', tone: 'orange' },
            ],
            board: [
              { label: 'l', value: '0', tone: 'blue' },
              { label: 'r', value: '8', tone: 'orange' },
            ],
          },
          {
            hint: 'Box 8 is ! — junk. r steps over it to box 7.',
            pointers: [
              { at: 0, label: 'l', tone: 'blue' },
              { at: 7, label: 'r', tone: 'orange' },
            ],
            marks: [{ from: 8, tone: 'faint', style: 'cross' }],
            hops: [{ from: 8, to: 7, tone: 'orange', label: 'skip' }],
            board: [
              { label: 'l', value: '0', tone: 'blue' },
              { label: 'r', value: '7', tone: 'orange' },
            ],
          },
          {
            hint: 'T vs t: lowercased, both are t. A match! Step both inward.',
            pointers: [
              { at: 0, label: 'l', tone: 'blue' },
              { at: 7, label: 'r', tone: 'orange' },
            ],
            marks: [
              { from: 8, tone: 'faint', style: 'cross' },
              { from: 0, tone: 'green', style: 'ring' },
              { from: 7, tone: 'green', style: 'ring' },
            ],
            board: [
              { label: 'compare', value: 't = t', tone: 'green' },
              { label: 'next', value: 'l 1, r 6' },
            ],
          },
          {
            hint: 'Box 1 and box 6: a vs a. Match. Step in.',
            pointers: [
              { at: 1, label: 'l', tone: 'blue' },
              { at: 6, label: 'r', tone: 'orange' },
            ],
            marks: [
              { from: 8, tone: 'faint', style: 'cross' },
              { from: 0, tone: 'green', style: 'done' },
              { from: 7, tone: 'green', style: 'done' },
              { from: 1, tone: 'green', style: 'ring' },
              { from: 6, tone: 'green', style: 'ring' },
            ],
            board: [
              { label: 'compare', value: 'a = a', tone: 'green' },
              { label: 'next', value: 'l 2, r 5' },
            ],
          },
          {
            hint: 'Box 2 and box 5: c vs c. Match. Step in.',
            pointers: [
              { at: 2, label: 'l', tone: 'blue' },
              { at: 5, label: 'r', tone: 'orange' },
            ],
            marks: [
              { from: 8, tone: 'faint', style: 'cross' },
              { from: 0, to: 1, tone: 'green', style: 'done' },
              { from: 6, to: 7, tone: 'green', style: 'done' },
              { from: 2, tone: 'green', style: 'ring' },
              { from: 5, tone: 'green', style: 'ring' },
            ],
            board: [
              { label: 'compare', value: 'c = c', tone: 'green' },
              { label: 'next', value: 'l 3, r 4' },
            ],
          },
          {
            hint: 'Box 4 is a space — junk. r steps over it, onto box 3. Now l and r share box 3.',
            pointers: [
              { at: 3, label: 'l', tone: 'blue' },
              { at: 3, label: 'r', tone: 'orange' },
            ],
            marks: [
              { from: 8, tone: 'faint', style: 'cross' },
              { from: 4, tone: 'faint', style: 'cross' },
              { from: 0, to: 2, tone: 'green', style: 'done' },
              { from: 5, to: 7, tone: 'green', style: 'done' },
            ],
            hops: [{ from: 4, to: 3, tone: 'orange', label: 'skip' }],
            board: [
              { label: 'l', value: '3', tone: 'blue' },
              { label: 'r', value: '3', tone: 'orange' },
            ],
          },
          {
            hint: 'The code still compares o with itself: a match, of course. Step in: l = 4, r = 2.',
            pointers: [
              { at: 4, label: 'l', tone: 'blue' },
              { at: 2, label: 'r', tone: 'orange' },
            ],
            marks: [
              { from: 8, tone: 'faint', style: 'cross' },
              { from: 4, tone: 'faint', style: 'cross' },
              { from: 0, to: 2, tone: 'green', style: 'done' },
              { from: 5, to: 7, tone: 'green', style: 'done' },
              { from: 3, tone: 'green', style: 'done' },
            ],
            board: [
              { label: 'l', value: '4', tone: 'blue' },
              { label: 'r', value: '2', tone: 'orange' },
              { label: 'l < r?', value: 'no → stop', tone: 'green' },
            ],
            say: { text: 'the fingers crossed: every pair matched', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'The owner was right',
      tone: 'pink',
      body: [
        'Every pair the fingers met was the same letter: t–t, a–a, c–c, and o in the middle. No mismatch, so the answer is [[green|true]].',
        'If any pair had been different, the fingers would have stopped right there and said **false**.',
      ],
      note: 'Answer: true. “Taco cat!” is a palindrome.',
      scene: {
        kind: 'array',
        headline: 'Taco cat! reads tacocat both ways',
        rows: [
          { label: 'sign', values: sign },
          { label: 'seen as', values: seen, showIndex: false },
        ],
        frames: [
          {
            hint: 'Read the clean letters left to right, or right to left: t a c o c a t.',
            marks: [
              { row: 0, from: 4, tone: 'faint', style: 'cross' },
              { row: 0, from: 8, tone: 'faint', style: 'cross' },
              { row: 1, from: 0, to: 3, tone: 'green', style: 'done' },
              { row: 1, from: 5, to: 7, tone: 'green', style: 'done' },
            ],
            board: [
              { label: 'pairs', value: '4 checked', tone: 'green' },
              { label: 'answer', value: 'true', tone: 'green' },
            ],
            say: { text: 'same forwards and backwards ✓', tone: 'green' },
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
        'l and r are the two fingers. The two small loops step over junk, and toLower shrinks capitals before the compare.',
      ],
      note: 'The inner loops also check l < r, so a finger never runs past the other one.',
      scene: {
        kind: 'code',
        code: "func isPalindrome(s string) bool {\n\tl, r := 0, len(s)-1\n\tfor l < r {\n\t\tfor l < r && !isAlnum(s[l]) {\n\t\t\tl++\n\t\t}\n\t\tfor l < r && !isAlnum(s[r]) {\n\t\t\tr--\n\t\t}\n\t\tif toLower(s[l]) != toLower(s[r]) {\n\t\t\treturn false\n\t\t}\n\t\tl++\n\t\tr--\n\t}\n\treturn true\n}\n\nfunc isAlnum(b byte) bool {\n\treturn (b >= 'a' && b <= 'z') || (b >= 'A' && b <= 'Z') || (b >= '0' && b <= '9')\n}\n\nfunc toLower(b byte) byte {\n\tif b >= 'A' && b <= 'Z' {\n\t\treturn b - 'A' + 'a'\n\t}\n\treturn b\n}\n",
        notes: [
          {
            match: 'l, r := 0, len(s)-1',
            note: 'one finger at each end',
            tone: 'blue',
            role: 'setup',
            why: 'Two [[green|fingers]] reading inward need no cleaned copy, just two numbers.',
          },
          {
            match: 'for l < r {',
            note: 'until the fingers meet or cross',
            tone: 'green',
            role: 'loop',
            why: 'When they meet, every pair has been checked; the middle o pairs with itself.',
          },
          {
            match: 'for l < r && !isAlnum(s[l]) {',
            note: 'l steps over junk',
            tone: 'blue',
            role: 'loop',
            why: 'Spaces and punctuation do not count, so l skips them before comparing.',
          },
          {
            match: 'l++',
            note: 'step past one junk box',
            tone: 'blue',
            role: 'move',
            why: 'In Taco cat! the left finger never meets junk before the middle.',
          },
          {
            match: 'for l < r && !isAlnum(s[r]) {',
            note: 'r steps over junk (the ! and the space)',
            tone: 'orange',
            role: 'loop',
            why: 'r skips ! at 8 and later the space at 4; l < r stops it running past l.',
          },
          {
            match: 'r--',
            note: 'step past one junk box',
            tone: 'orange',
            role: 'move',
            why: 'r moves from 8 to 7 to land on the t.',
          },
          {
            match: 'if toLower(s[l]) != toLower(s[r]) {',
            note: 'different letters? not a palindrome',
            tone: 'red',
            role: 'compare',
            why: 'Lowercasing makes T match t; pairs t–t, a–a, c–c, o–o all match.',
          },
          {
            match: 'return false',
            note: 'a mismatch: false',
            tone: 'red',
            role: 'result',
            why: 'One different pair is enough to say no.',
          },
          {
            match: 'l++',
            note: 'left finger steps inward',
            tone: 'blue',
            role: 'move',
            why: 'This pair matched, so both fingers move to the next pair.',
          },
          {
            match: 'r--',
            note: 'right finger steps inward',
            tone: 'orange',
            role: 'move',
            why: '…keeping the fingers mirror images of each other.',
          },
          {
            match: 'return true',
            note: 'every pair matched',
            tone: 'green',
            role: 'result',
            why: 'Taco cat! reads tacocat both ways, so the owner was right.',
          },
          {
            match: "return (b >= 'a' && b <= 'z')",
            note: 'letter or digit?',
            tone: 'orange',
            role: 'result',
            why: 'Only a–z, A–Z and 0–9 count; everything else is junk to step over.',
          },
          {
            match: "if b >= 'A' && b <= 'Z' {",
            note: 'a capital letter?',
            tone: 'purple',
            role: 'branch',
            why: 'Only A–Z need shrinking; small letters and digits pass through unchanged.',
          },
          {
            match: "return b - 'A' + 'a'",
            note: 'T: 84 − 65 + 97 = 116 = t',
            tone: 'purple',
            role: 'result',
            why: 'Capitals and small letters sit in matching rows, so distance from A plus a gives the small one.',
          },
          {
            match: 'return b',
            note: 'anything else stays as it is',
            tone: 'purple',
            role: 'result',
            why: 'Small letters and digits are already in the form we compare.',
          },
        ],
        cost: {
          time: 'each finger crosses each box at most once → O(n)',
          space: 'just two finger numbers → O(1)',
        },
      },
    },
  ],
};

export default spec;
