import type { ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: s = "Taco cat!" → true. Instrumented Go (␣ is the space):
 *   copy: i=0 'T' keep as 't' → [t]; i=1..3 a c o kept → [t a c o]; i=4 ' ' dropped;
 *         i=5..7 c a t kept → filtered[4..6]; i=8 '!' dropped → filtered = "tacocat" (7 bytes).
 *   check: (left 0, right 6) t=t, (1, 5) a=a, (2, 4) c=c; then left 3 = right 3 → loop ends → true.
 *   The middle o is never compared (the main way compares it with itself).
 *   The Python twin compares filtered with filtered[::-1]; the Go matches the two ends inwards.
 */

const sign = ['T', 'a', 'c', 'o', '␣', 'c', 'a', 't', '!'];
const clean = ['t', 'a', 'c', 'o', 'c', 'a', 't'];
const blank = ['', '', '', '', '', '', ''];

const spec: ScribbleSpec = {
  itemId: 'valid-palindrome-core',
  solution: {
    approachId: 'normalize-and-reverse',
    label: 'Normalize and reverse',
    file: 'variants/normalize-and-reverse.go',
  },
  title: 'Valid Palindrome by cleaning a copy',
  kicker: 'Copy only the sign’s letters into a clean row, then check that row end to end',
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
        footer: 'This time: copy out the clean letters first, then check.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Check the sign, or a clean copy?',
      tone: 'pink',
      body: [
        'The main way puts two fingers on the sign itself and walks them in, stepping over junk as they go. It needs no copy at all.',
        'This way does the cleaning **first**: it writes a [[green|clean copy]] with only letters and digits, capitals shrunk. Checking the copy is then simple: no junk left to step over. The price is memory as long as the sign.',
      ],
      note: 'The name says “reverse”. A row matches its own reverse exactly when its two ends match, pair by pair, inwards: that is what the Go checks.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to test the sign',
        cards: [
          {
            title: 'Two fingers',
            lines: ['walk in on the sign', 'skip junk on the way', 'the main way'],
            value: 'O(1) space',
            tone: 'blue',
            icon: 'magnifier',
          },
          {
            title: 'Clean copy',
            lines: ['copy letters and digits', 'shrink every capital', 'check the copy’s ends'],
            value: 'O(n) space',
            tone: 'green',
            icon: 'scroll',
            wins: true,
          },
        ],
        footer: 'Both read the sign about once: O(n) time.',
      },
    },
    {
      id: 'idea',
      label: 'Two jobs',
      title: 'Clean first, check second',
      tone: 'orange',
      body: [
        'Job 1: walk the sign once and copy every letter or digit into a new row, shrinking capitals on the way. Junk is simply not copied.',
        'Job 2: check the [[green|clean row]] from both ends. Every box in it counts, so there is nothing to skip.',
      ],
      note: 'The copy is shorter than the sign: 9 boxes in, 7 boxes out.',
      scene: {
        kind: 'array',
        headline: 'The sign and its clean copy',
        rows: [
          { label: 'sign', values: sign },
          { label: 'copy', values: clean },
        ],
        frames: [
          {
            hint: 'The space and the ! are not copied, so the letters after them slide left in the copy.',
            marks: [
              { row: 0, from: 4, tone: 'faint', style: 'cross' },
              { row: 0, from: 8, tone: 'faint', style: 'cross' },
              { row: 1, from: 0, to: 6, tone: 'green', style: 'fill' },
            ],
            links: [
              { from: [0, 0], to: [1, 0], tone: 'pink', label: 'lower' },
              { from: [0, 5], to: [1, 4], tone: 'blue', label: 'slides' },
            ],
            board: [
              { label: 'sign', value: '9 boxes' },
              { label: 'copy', value: '7 boxes', tone: 'green' },
            ],
            say: { text: 'job 1: copy · job 2: check the copy', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'copy',
      label: 'Make the copy',
      title: 'Copy the letters, drop the junk',
      tone: 'green',
      body: [
        'Finger [[purple|i]] walks the sign box by box. A letter or digit goes on the end of the copy, lowercased. Anything else is left behind.',
        'To shrink a capital, take its distance from A and add it to a: for T, 84 − 65 + 97 = [[pink|116]], which is t.',
      ],
      note: 'The copy is a brand-new row. The sign itself is never changed.',
      scene: {
        kind: 'array',
        headline: 'Build the clean copy',
        rows: [
          { label: 'sign', values: sign },
          { label: 'copy', values: blank },
        ],
        frames: [
          {
            hint: 'i starts at box 0 of the sign. The copy is still empty.',
            pointers: [{ row: 0, at: 0, label: 'i', tone: 'purple' }],
            board: [{ label: 'copy', value: '(empty)' }],
          },
          {
            hint: 'Box 0 is T, a letter. Shrink it to t and put it in the copy.',
            values: [sign, ['t', '', '', '', '', '', '']],
            pointers: [{ row: 0, at: 0, label: 'i', tone: 'purple' }],
            marks: [
              { row: 0, from: 0, tone: 'pink', style: 'ring' },
              { row: 1, from: 0, tone: 'pink', style: 'fill' },
            ],
            links: [{ from: [0, 0], to: [1, 0], tone: 'pink', label: 'lower' }],
            board: [
              { label: 'T', value: '84 − 65 + 97 = 116', tone: 'pink' },
              { label: 'copy', value: 't', tone: 'green' },
            ],
          },
          {
            hint: 'Boxes 1 to 3 are a, c, o: small letters already, copied as they are.',
            values: [sign, ['t', 'a', 'c', 'o', '', '', '']],
            pointers: [{ row: 0, at: 3, label: 'i', tone: 'purple' }],
            marks: [
              { row: 0, from: 1, to: 3, tone: 'green', style: 'bracket' },
              { row: 1, from: 1, to: 3, tone: 'green', style: 'fill' },
            ],
            board: [{ label: 'copy', value: 'taco', tone: 'green' }],
          },
          {
            hint: 'Box 4 is a space: junk. Nothing goes into the copy.',
            pointers: [{ row: 0, at: 4, label: 'i', tone: 'purple' }],
            marks: [{ row: 0, from: 4, tone: 'red', style: 'cross' }],
            board: [
              { label: 'box 4', value: 'space → skip', tone: 'red' },
              { label: 'copy', value: 'taco', tone: 'green' },
            ],
          },
          {
            hint: 'Boxes 5 to 7 are c, a, t. They land in copy spots 4 to 6, one spot further left.',
            values: [sign, clean],
            pointers: [{ row: 0, at: 7, label: 'i', tone: 'purple' }],
            marks: [
              { row: 0, from: 4, tone: 'faint', style: 'cross' },
              { row: 0, from: 5, to: 7, tone: 'green', style: 'bracket' },
              { row: 1, from: 4, to: 6, tone: 'green', style: 'fill' },
            ],
            links: [{ from: [0, 5], to: [1, 4], tone: 'blue', label: 'slides' }],
            board: [{ label: 'copy', value: 'tacocat', tone: 'green' }],
          },
          {
            hint: 'Box 8 is ! — junk, left behind. The copy is done: 7 clean letters.',
            pointers: [{ row: 0, at: 8, label: 'i', tone: 'purple' }],
            marks: [
              { row: 0, from: 4, tone: 'faint', style: 'cross' },
              { row: 0, from: 8, tone: 'red', style: 'cross' },
              { row: 1, from: 0, to: 6, tone: 'green', style: 'done' },
            ],
            board: [
              { label: 'box 8', value: '! → skip', tone: 'red' },
              { label: 'copy', value: 'tacocat (7)', tone: 'green' },
            ],
            say: { text: 'job 1 done: the copy holds only letters', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'check',
      label: 'Check the copy',
      title: 'Match the copy’s ends, inwards',
      tone: 'blue',
      body: [
        '[[blue|left]] starts on the copy’s first box, [[orange|right]] on its last. Same letter? Both step one box inward. Different? Stop: **false**.',
        'No junk is left in the copy, so the fingers never have to skip anything.',
      ],
      note: 'The loop runs while left < right. When they meet on the middle box, it stops: one letter always matches itself.',
      scene: {
        kind: 'array',
        headline: 'Compare the outside pair, then step in',
        rows: [{ label: 'copy', values: clean }],
        frames: [
          {
            hint: 'left starts at box 0, right at box 6, the copy’s last box.',
            pointers: [
              { at: 0, label: 'left', tone: 'blue' },
              { at: 6, label: 'right', tone: 'orange' },
            ],
            board: [
              { label: 'left', value: '0', tone: 'blue' },
              { label: 'right', value: '6', tone: 'orange' },
            ],
          },
          {
            hint: 't vs t: the same. Step both inward.',
            pointers: [
              { at: 0, label: 'left', tone: 'blue' },
              { at: 6, label: 'right', tone: 'orange' },
            ],
            marks: [
              { from: 0, tone: 'green', style: 'ring' },
              { from: 6, tone: 'green', style: 'ring' },
            ],
            board: [
              { label: 'compare', value: 't = t', tone: 'green' },
              { label: 'next', value: 'left 1, right 5' },
            ],
          },
          {
            hint: 'Box 1 and box 5: a vs a. The same. Step in.',
            pointers: [
              { at: 1, label: 'left', tone: 'blue' },
              { at: 5, label: 'right', tone: 'orange' },
            ],
            marks: [
              { from: 0, tone: 'green', style: 'done' },
              { from: 6, tone: 'green', style: 'done' },
              { from: 1, tone: 'green', style: 'ring' },
              { from: 5, tone: 'green', style: 'ring' },
            ],
            board: [
              { label: 'compare', value: 'a = a', tone: 'green' },
              { label: 'next', value: 'left 2, right 4' },
            ],
          },
          {
            hint: 'Box 2 and box 4: c vs c. The same. Step in.',
            pointers: [
              { at: 2, label: 'left', tone: 'blue' },
              { at: 4, label: 'right', tone: 'orange' },
            ],
            marks: [
              { from: 0, to: 1, tone: 'green', style: 'done' },
              { from: 5, to: 6, tone: 'green', style: 'done' },
              { from: 2, tone: 'green', style: 'ring' },
              { from: 4, tone: 'green', style: 'ring' },
            ],
            board: [
              { label: 'compare', value: 'c = c', tone: 'green' },
              { label: 'next', value: 'left 3, right 3' },
            ],
          },
          {
            hint: 'left and right both sit on box 3. 3 < 3 is false, so the loop stops. o is not compared.',
            pointers: [
              { at: 3, label: 'left', tone: 'blue' },
              { at: 3, label: 'right', tone: 'orange' },
            ],
            marks: [
              { from: 0, to: 2, tone: 'green', style: 'done' },
              { from: 4, to: 6, tone: 'green', style: 'done' },
              { from: 3, tone: 'faint', style: 'ring' },
            ],
            board: [
              { label: 'left<right?', value: '3 < 3: no → stop', tone: 'green' },
              { label: 'mismatches', value: '0', tone: 'green' },
            ],
            say: { text: 'every pair matched → true', tone: 'green' },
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
        'The clean copy is [[green|tacocat]], and its three outside pairs all matched: t–t, a–a, c–c. So the answer is [[green|true]].',
        'If any pair had been different, the loop would have returned **false** right there.',
      ],
      note: 'Answer: true. “Taco cat!” is a palindrome.',
      scene: {
        kind: 'array',
        headline: 'tacocat reads the same both ways',
        rows: [
          { label: 'sign', values: sign },
          { label: 'copy', values: clean },
        ],
        frames: [
          {
            hint: 'Read the copy left to right, or right to left: t a c o c a t.',
            marks: [
              { row: 0, from: 4, tone: 'faint', style: 'cross' },
              { row: 0, from: 8, tone: 'faint', style: 'cross' },
              { row: 1, from: 0, to: 2, tone: 'green', style: 'done' },
              { row: 1, from: 4, to: 6, tone: 'green', style: 'done' },
            ],
            board: [
              { label: 'pairs', value: '3 checked', tone: 'green' },
              { label: 'answer', value: 'true', tone: 'green' },
            ],
            say: { text: 'same forwards and backwards ✓', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'cost',
      label: 'The price',
      title: 'The copy costs memory',
      tone: 'purple',
      body: [
        'The time is fine: one walk over the sign, then half a walk over the copy.',
        'But the copy can be as long as the sign. A sign of only letters is copied box for box, while the two-finger way only ever keeps [[purple|two numbers]].',
      ],
      note: 'Making the cleaning a separate step is easier to read and test. You pay for it in memory.',
      scene: {
        kind: 'growth',
        headline: 'Most memory the clean copy can need',
        rows: [
          { left: '“Taco cat!”', right: '7 boxes' },
          { left: '1,000 boxes', right: 'up to 1,000 boxes' },
          { left: '1 million', right: 'up to 1 million boxes' },
        ],
        mood: 'worried',
        footer: 'Two fingers on the sign: always just 2 numbers.',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'The first loop is job 1: it builds filtered, the clean copy. The second loop is job 2: left and right match the copy’s ends, inwards.',
      ],
      note: 'filtered is made with room for the whole sign, so appending never has to grow it.',
      scene: {
        kind: 'code',
        code: "func isPalindrome(s string) bool {\n\tfiltered := make([]byte, 0, len(s))\n\tfor i := 0; i < len(s); i++ {\n\t\tif palindromeASCIIAlnum(s[i]) {\n\t\t\tfiltered = append(filtered, palindromeLower(s[i]))\n\t\t}\n\t}\n\tfor left, right := 0, len(filtered)-1; left < right; left, right = left+1, right-1 {\n\t\tif filtered[left] != filtered[right] {\n\t\t\treturn false\n\t\t}\n\t}\n\treturn true\n}\n\nfunc palindromeASCIIAlnum(value byte) bool {\n\treturn (value >= 'a' && value <= 'z') || (value >= 'A' && value <= 'Z') || (value >= '0' && value <= '9')\n}\n\nfunc palindromeLower(value byte) byte {\n\tif value >= 'A' && value <= 'Z' {\n\t\treturn value - 'A' + 'a'\n\t}\n\treturn value\n}\n",
        notes: [
          {
            match: 'filtered := make([]byte, 0, len(s))',
            note: 'the clean copy, empty to start',
            tone: 'green',
            role: 'setup',
            why: 'This way makes a clean copy first, an extra n bytes, so the check never has to skip punctuation.',
          },
          {
            match: 'for i := 0; i < len(s); i++',
            note: 'i walks the sign box by box',
            tone: 'purple',
            role: 'loop',
            why: 'Every character is looked at once to decide if it is kept.',
          },
          {
            match: 'if palindromeASCIIAlnum(s[i])',
            note: 'letter or digit? keep it',
            tone: 'blue',
            role: 'compare',
            why: 'Spaces and ! do not count, so they never reach the copy.',
          },
          {
            match: 'filtered = append(filtered, palindromeLower(s[i]))',
            note: 'copy it, capitals shrunk',
            tone: 'green',
            role: 'push',
            why: 'T and t must match, so every letter is stored small: tacocat.',
          },
          {
            match:
              'for left, right := 0, len(filtered)-1; left < right; left, right = left+1, right-1',
            note: 'one finger on each end of the copy',
            tone: 'blue',
            role: 'loop',
            why: 'The fingers meet in the middle; the middle o is never compared.',
          },
          {
            match: 'if filtered[left] != filtered[right]',
            note: 'different? not a palindrome',
            tone: 'red',
            role: 'compare',
            why: 't = t, a = a, c = c here, so it never fires.',
          },
          {
            match: 'return false',
            note: 'stop at the first mismatch',
            tone: 'red',
            role: 'result',
            why: 'One different pair is proof.',
          },
          {
            match: 'return true',
            note: 'every pair matched',
            tone: 'green',
            role: 'result',
            why: 'Taco cat! reads the same both ways.',
          },
          {
            match: "return (value >= 'a' && value <= 'z')",
            note: 'a–z, A–Z or 0–9?',
            tone: 'blue',
            role: 'compare',
            why: 'Byte ranges keep it to plain letters and digits, with no unicode package.',
          },
          {
            match: "if value >= 'A' && value <= 'Z'",
            note: 'a capital letter?',
            tone: 'pink',
            role: 'compare',
            why: 'Only capitals change; everything else is already small.',
          },
          {
            match: "return value - 'A' + 'a'",
            note: 'T: 84 − 65 + 97 = 116 = t',
            tone: 'pink',
            role: 'result',
            why: 'Capitals and small letters sit 32 apart in the byte table.',
          },
          {
            match: 'return value',
            note: 'already small: unchanged',
            tone: 'pink',
            role: 'result',
            why: 'Small letters and digits pass straight through.',
          },
        ],
        cost: {
          time: 'one pass to copy, half a pass to check → O(n)',
          space: 'a clean copy as long as the sign → O(n)',
        },
      },
    },
  ],
};

export default spec;
