import type { ScribbleSpec } from '../../spec/scribbleSpec';

/* Example: s = "MINIMUM", k = 2 → true (longest mirror "MINIM" = 5, 7 − 5 = 2 ≤ 2). */

const word = ['M', 'I', 'N', 'I', 'M', 'U', 'M'];

const rows = [
  { label: 'letters', values: word },
  { label: 'dp', values: [1, 1, 1, 1, 1, 1, 1] },
];

const spec: ScribbleSpec = {
  itemId: 'imp-85-valid-palindrome-iii',
  title: 'How Valid Palindrome III works',
  kicker: 'MINIMUM on a whiteboard, an eraser with two rubs left',
  steps: [
    {
      id: 'story',
      label: 'The eraser',
      title: 'Erase two, get a mirror?',
      tone: 'teal',
      body: [
        'The whiteboard says [[blue|M I N I M U M]]. Your eraser is nearly dead: it can wipe out at most [[orange|2 letters]].',
        'Can you erase at most 2 letters so that what is left reads the **same forwards and backwards**? A word like that is a **palindrome**.',
      ],
      note: 'Erasing never moves letters — the rest stay in order.',
      scene: {
        kind: 'story',
        headline: 'At most 2 erasures to a palindrome?',
        props: [
          { icon: 'letters', label: 'MINIMUM', sub: '7 letters', tone: 'blue' },
          { icon: 'box', label: 'Eraser', sub: 'at most 2 rubs', tone: 'orange', badge: 'k = 2' },
          { icon: 'crown', label: 'Palindrome?', sub: 'same both ways', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'Answer true or false.',
      },
    },
    {
      id: 'flip',
      label: 'Erase or keep?',
      title: 'Erase and check?',
      tone: 'pink',
      body: [
        'The obvious way: try erasing every set of 0, 1 or 2 letters and check what is left. For MINIMUM that is already [[red|29 tries]].',
        'Flip it around: erasing the **fewest** letters is the same as keeping the **longest** palindrome. Find that, and the rest is subtraction.',
      ],
      note: 'erasures needed = letters − longest palindrome you can keep',
      scene: {
        kind: 'cards',
        headline: 'Erase, or keep?',
        cards: [
          {
            title: 'Erase & check',
            lines: ['every 0, 1 or 2 letters', 'check each leftover'],
            value: '29 tries',
            tone: 'red',
            icon: 'magnifier',
          },
          {
            title: 'Keep the most',
            lines: ['find the longest mirror', 'erase all the others'],
            value: '7 − best',
            tone: 'green',
            icon: 'crown',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'too-many',
      label: 'Tries pile up',
      title: 'Tries pile up',
      tone: 'pink',
      body: [
        'With n letters and an eraser for k of them, the number of sets to erase grows **really** fast.',
      ],
      note: 'Keeping the longest mirror needs no guessing at all.',
      scene: {
        kind: 'growth',
        headline: 'Sets of letters to try erasing',
        icon: 'letters',
        rows: [
          { left: 'n=7, k=2', right: '29 tries' },
          { left: 'n=20, k=5', right: '21,700 tries' },
          { left: 'n=100, k=10', right: '~19 trillion' },
        ],
        mood: 'dizzy',
      },
    },
    {
      id: 'keep',
      label: 'Keep a mirror',
      title: 'Erase the fewest = keep the most',
      tone: 'green',
      body: [
        'Hidden inside MINIMUM is the palindrome [[green|M I N I M]]. Keep those 5 letters and you only erase [[red|2]].',
        'Is 5 really the longest we can keep? Let’s make the computer find out.',
      ],
      note: 'Kept letters don’t need to be side by side — only in order.',
      scene: {
        kind: 'array',
        headline: 'Keep M I N I M, erase the rest',
        rows: [{ values: word }],
        frames: [
          {
            hint: 'Keep letters 0 to 4: M I N I M reads the same both ways.',
            marks: [
              { from: 0, to: 4, tone: 'green', style: 'fill' },
              { from: 5, to: 6, tone: 'red', style: 'cross' },
            ],
            say: { text: '7 letters − 5 kept = 2 erased', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'two-ends',
      label: 'Two ends',
      title: 'Look at the two ends',
      tone: 'orange',
      body: [
        'To find the longest palindrome in any piece, look at its two end letters. If they [[green|match]], they wrap the best of the inside: **inside + 2**.',
        'If they don’t, one end must go: keep the better of [[blue|dropping the left end]] and [[orange|dropping the right end]].',
      ],
      note: 'ends match → inside + 2 · ends differ → max(drop left, drop right)',
      scene: {
        kind: 'array',
        headline: 'Every piece asks about its two ends',
        rows: [{ values: word }],
        frames: [
          {
            hint: 'Piece 0–4, M I N I M: M = M, inside I N I is 3 → 3 + 2 = 5.',
            marks: [
              { from: 0, to: 4, tone: 'green', style: 'bracket' },
              { from: 0, tone: 'green', style: 'ring' },
              { from: 4, tone: 'green', style: 'ring' },
              { from: 1, to: 3, tone: 'green', style: 'fill' },
            ],
            board: [
              { label: 'inside', value: '3', tone: 'green' },
              { label: 'best', value: '3 + 2 = 5', tone: 'green' },
            ],
          },
          {
            hint: 'Piece 1–5, I N I M U: I ≠ U. Drop left → N I M U (1), drop right → I N I M (3).',
            marks: [
              { from: 1, to: 5, tone: 'orange', style: 'bracket' },
              { from: 1, tone: 'blue', style: 'ring' },
              { from: 5, tone: 'orange', style: 'ring' },
            ],
            board: [
              { label: 'drop left', value: '1', tone: 'blue' },
              { label: 'drop right', value: '3', tone: 'orange' },
              { label: 'best', value: '3', tone: 'orange' },
            ],
          },
        ],
      },
    },
    {
      id: 'one-row',
      label: 'One row, right to left',
      title: 'One row, rewritten again and again',
      tone: 'purple',
      body: [
        'The code keeps just [[purple|one row]] of numbers, dp. It moves the start letter i from the right end to the left. While it works on i, **dp[j] = the longest palindrome in the piece from i to j**.',
        'Each new i rewrites the row using the old numbers, so memory stays tiny.',
      ],
      note: 'Boxes left of i are not part of any piece yet — ignore them.',
      scene: {
        kind: 'array',
        headline: 'dp[j] = best palindrome from i to j',
        rows,
        frames: [
          {
            hint: 'Start: every box is 1 — a single letter is a palindrome.',
            marks: [{ row: 1, from: 0, to: 6, tone: 'green', style: 'fill' }],
          },
          {
            hint: 'i = 5 (U): piece U M has no match. Nothing changes.',
            pointers: [{ at: 5, label: 'i', tone: 'blue' }],
            marks: [
              { from: 5, to: 6, tone: 'blue', style: 'bracket' },
              { row: 1, from: 0, to: 4, tone: 'faint', style: 'fill' },
            ],
          },
          {
            hint: 'i = 4 (M): piece M U M — the ends match: 1 + 2 = 3.',
            values: [word, [1, 1, 1, 1, 1, 1, 3]],
            pointers: [{ at: 4, label: 'i', tone: 'blue' }],
            marks: [
              { from: 4, to: 6, tone: 'blue', style: 'bracket' },
              { row: 1, from: 0, to: 3, tone: 'faint', style: 'fill' },
            ],
          },
          {
            hint: 'i = 3 (I): no new matches — the 3 from M U M stays.',
            pointers: [{ at: 3, label: 'i', tone: 'blue' }],
            marks: [
              { from: 3, to: 6, tone: 'blue', style: 'bracket' },
              { row: 1, from: 0, to: 2, tone: 'faint', style: 'fill' },
            ],
          },
          {
            hint: 'i = 2 (N): there’s no other N to pair with. Same row again.',
            pointers: [{ at: 2, label: 'i', tone: 'blue' }],
            marks: [
              { from: 2, to: 6, tone: 'blue', style: 'bracket' },
              { row: 1, from: 0, to: 1, tone: 'faint', style: 'fill' },
            ],
          },
          {
            hint: 'i = 1 (I): I N I is a palindrome of 3, and the longer pieces carry that 3.',
            values: [word, [1, 1, 1, 3, 3, 3, 3]],
            pointers: [{ at: 1, label: 'i', tone: 'blue' }],
            marks: [
              { from: 1, to: 6, tone: 'blue', style: 'bracket' },
              { row: 1, from: 0, tone: 'faint', style: 'fill' },
            ],
          },
          {
            hint: 'i = 0 (M): M + I N I + M = 5. The last box covers the whole word.',
            values: [word, [1, 1, 1, 3, 5, 5, 5]],
            pointers: [{ at: 0, label: 'i', tone: 'blue' }],
            marks: [
              { from: 0, to: 6, tone: 'blue', style: 'bracket' },
              { row: 1, from: 6, tone: 'pink', style: 'ring' },
            ],
            say: { text: 'longest palindrome in MINIMUM: 5', tone: 'pink' },
          },
        ],
      },
    },
    {
      id: 'prev',
      label: 'Zoom in: i = 0',
      title: 'Inside one row: the prev trick',
      tone: 'purple',
      body: [
        'Rewriting a row in place is risky. When the ends match we need the **old** number for the inside piece — but the box holding it may already be overwritten.',
        'So before changing dp[j], the code saves its old value. That becomes [[purple|prev]] for the next box: prev is always the inside of the current piece.',
      ],
      note: 'tmp saves the old dp[j]; prev = tmp hands it to the next box.',
      scene: {
        kind: 'array',
        headline: 'Row i = 0, box by box',
        rows: [
          { label: 'letters', values: word },
          { label: 'dp', values: [1, 1, 1, 3, 3, 3, 3] },
        ],
        frames: [
          {
            hint: 'j = 1, piece M I: the ends differ and the left box (1) isn’t bigger. Keep 1.',
            pointers: [
              { at: 0, label: 'i', tone: 'blue' },
              { at: 1, label: 'j', tone: 'orange' },
            ],
            marks: [{ from: 0, to: 1, tone: 'orange', style: 'bracket' }],
            board: [
              { label: 'prev', value: '0', tone: 'purple' },
              { label: 'piece', value: 'M I', tone: 'orange' },
            ],
          },
          {
            hint: 'j = 2, piece M I N: the ends differ. Keep 1.',
            pointers: [
              { at: 0, label: 'i', tone: 'blue' },
              { at: 2, label: 'j', tone: 'orange' },
            ],
            marks: [{ from: 0, to: 2, tone: 'orange', style: 'bracket' }],
            board: [
              { label: 'prev', value: '1', tone: 'purple' },
              { label: 'piece', value: 'M I N', tone: 'orange' },
            ],
          },
          {
            hint: 'j = 3, piece M I N I: the ends differ. The old 3 (I N I) stays.',
            pointers: [
              { at: 0, label: 'i', tone: 'blue' },
              { at: 3, label: 'j', tone: 'orange' },
            ],
            marks: [{ from: 0, to: 3, tone: 'orange', style: 'bracket' }],
            board: [
              { label: 'prev', value: '1', tone: 'purple' },
              { label: 'piece', value: 'M I N I', tone: 'orange' },
            ],
          },
          {
            hint: 'j = 4, piece M I N I M: M = M! prev = old 3 (I N I), so 3 + 2 = 5.',
            values: [word, [1, 1, 1, 3, 5, 3, 3]],
            pointers: [
              { at: 0, label: 'i', tone: 'blue' },
              { at: 4, label: 'j', tone: 'orange' },
            ],
            marks: [
              { from: 0, to: 4, tone: 'green', style: 'bracket' },
              { row: 1, from: 3, tone: 'purple', style: 'ring' },
            ],
            board: [
              { label: 'prev', value: '3', tone: 'purple' },
              { label: 'piece', value: 'M I N I M', tone: 'green' },
            ],
          },
          {
            hint: 'j = 5: M ≠ U, but the box on the left now holds 5 — bigger, so copy it.',
            values: [word, [1, 1, 1, 3, 5, 5, 3]],
            pointers: [
              { at: 0, label: 'i', tone: 'blue' },
              { at: 5, label: 'j', tone: 'orange' },
            ],
            marks: [{ from: 0, to: 5, tone: 'orange', style: 'bracket' }],
            hops: [{ row: 1, from: 4, to: 5, tone: 'orange', label: 'bigger' }],
            board: [
              { label: 'prev', value: '3', tone: 'purple' },
              { label: 'piece', value: 'M I N I M U', tone: 'orange' },
            ],
          },
          {
            hint: 'j = 6: M = M! prev = the old 3 (I N I M U), so 3 + 2 = 5.',
            values: [word, [1, 1, 1, 3, 5, 5, 5]],
            pointers: [
              { at: 0, label: 'i', tone: 'blue' },
              { at: 6, label: 'j', tone: 'orange' },
            ],
            marks: [
              { from: 0, to: 6, tone: 'green', style: 'bracket' },
              { row: 1, from: 6, tone: 'pink', style: 'ring' },
            ],
            board: [
              { label: 'prev', value: '3', tone: 'purple' },
              { label: 'piece', value: 'M I N I M U M', tone: 'green' },
            ],
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Read the answer',
      tone: 'pink',
      body: [
        'The last box says the longest palindrome in MINIMUM is [[green|5]]. So we must erase 7 − 5 = **2** letters.',
        '2 ≤ 2, so the answer is [[pink|true]]: erase U and the last M to leave MINIM. With only 1 rub left, it would be false.',
      ],
      note: 'Answer: true.',
      scene: {
        kind: 'array',
        headline: '7 − 5 = 2 erasures ≤ k = 2',
        rows: [
          { label: 'letters', values: word },
          { label: 'dp', values: [1, 1, 1, 3, 5, 5, 5] },
        ],
        frames: [
          {
            hint: 'Keep M I N I M, erase U and M: exactly 2 rubs.',
            marks: [
              { from: 0, to: 4, tone: 'green', style: 'fill' },
              { from: 5, to: 6, tone: 'red', style: 'cross' },
              { row: 1, from: 6, tone: 'pink', style: 'ring' },
            ],
            board: [
              { label: 'erase', value: '7 − 5 = 2', tone: 'red' },
              { label: 'k', value: '2', tone: 'orange' },
              { label: 'answer', value: 'true', tone: 'pink' },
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
        'One row of numbers, a loop that moves i right to left, and two little variables (tmp and prev) that rescue the old numbers.',
      ],
      note: 'About n × n ÷ 2 pieces, but only one row of memory.',
      scene: {
        kind: 'code',
        code: 'func isValidPalindrome(s string, k int) bool {\n\tn := len(s)\n\tdp := make([]int, n)\n\tfor i := range dp {\n\t\tdp[i] = 1\n\t}\n\tfor i := n - 2; i >= 0; i-- {\n\t\tprev := 0\n\t\tfor j := i + 1; j < n; j++ {\n\t\t\ttmp := dp[j]\n\t\t\tif s[i] == s[j] {\n\t\t\t\tdp[j] = prev + 2\n\t\t\t} else if dp[j-1] > dp[j] {\n\t\t\t\tdp[j] = dp[j-1]\n\t\t\t}\n\t\t\tprev = tmp\n\t\t}\n\t}\n\treturn n-dp[n-1] <= k\n}\n',
        notes: [
          {
            match: 'n := len(s)',
            note: '7 letters on the board',
            tone: 'teal',
            role: 'setup',
            why: 'The number of erasures is the letters minus the longest palindrome we can keep.',
          },
          {
            match: 'dp := make([]int, n)',
            note: 'one row of answers',
            tone: 'purple',
            role: 'setup',
            why: 'dp[j] is the longest palindrome from start letter i to j — one row is rewritten for every i.',
          },
          {
            match: 'for i := range dp',
            note: 'set every box…',
            tone: 'green',
            role: 'loop',
            why: 'Before any piece is longer than one letter, each box covers a single letter.',
          },
          {
            match: 'dp[i] = 1',
            note: 'one letter alone is a palindrome',
            tone: 'green',
            role: 'store',
            why: 'A single letter reads the same both ways.',
          },
          {
            match: 'for i := n - 2',
            note: 'start letter moves right to left',
            tone: 'blue',
            role: 'loop',
            why: 'Each new start i needs the answers for start i + 1, which the row still holds.',
          },
          {
            match: 'prev := 0',
            note: 'the first piece’s inside is empty',
            tone: 'purple',
            role: 'setup',
            why: 'For the piece i..i+1 the inside has no letters, so it counts 0.',
          },
          {
            match: 'for j := i + 1; j < n; j++',
            note: 'grow the piece to the right',
            tone: 'blue',
            role: 'loop',
            why: 'Pieces from i get longer one letter at a time.',
          },
          {
            match: 'tmp := dp[j]',
            note: 'save the old box before overwriting',
            tone: 'purple',
            role: 'setup',
            why: 'The old dp[j] is the piece i+1..j, which the next box needs as its inside.',
          },
          {
            match: 'if s[i] == s[j]',
            note: 'do the two ends match?',
            tone: 'green',
            role: 'compare',
            why: 'Matching end letters wrap the best palindrome of the inside.',
          },
          {
            match: 'dp[j] = prev + 2',
            note: 'match: inside + 2',
            tone: 'green',
            role: 'store',
            why: 'The two M’s of MINIM wrap I N I: 3 + 2 = 5.',
          },
          {
            match: 'dp[j-1] > dp[j]',
            note: 'no match: keep the bigger drop',
            tone: 'orange',
            role: 'compare',
            why: 'One end must go: dp[j−1] drops the [[orange|right]] end, the old dp[j] drops the [[blue|left]] end.',
          },
          {
            match: 'dp[j] = dp[j-1]',
            note: 'dropping the right end wins',
            tone: 'orange',
            role: 'store',
            why: 'Otherwise dp[j] already holds the drop-the-left answer and stays.',
          },
          {
            match: 'prev = tmp',
            note: 'old box = the next piece’s inside',
            tone: 'purple',
            role: 'move',
            why: 'The saved old value is exactly the inside piece for the next j.',
          },
          {
            match: 'return n-dp[n-1] <= k',
            note: 'erasures = n − longest ≤ k?',
            tone: 'pink',
            role: 'result',
            why: '7 − 5 = 2 erasures, and the eraser has 2: [[pink|true]].',
          },
        ],
        cost: {
          time: 'every piece (i, j) once → O(n²)',
          space: 'one row of n boxes → O(n)',
        },
      },
    },
  ],
};

export default spec;
