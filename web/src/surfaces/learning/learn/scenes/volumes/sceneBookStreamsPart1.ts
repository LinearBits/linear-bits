import { requireStreamProblem } from '../problems/sceneStreamProblems';
import type { SceneMotifId } from '../sceneMotifs';
import { drawn, type SceneBookEntry } from '../sceneBookTypes';

const LINE_ITERATOR_MOTIFS = [
  'one-pass-only',
  'line-buffer',
  'resumable-cursor',
  'leftover-buffer',
] as const satisfies readonly SceneMotifId[];

const WORD_COUNT_MOTIFS = [
  'one-pass-only',
  'token-split',
  'running-total',
] as const satisfies readonly SceneMotifId[];

const PAREN_PAD_MOTIFS = [
  'one-pass-only',
  'rebuilt-output',
  'blank-token-filter',
] as const satisfies readonly SceneMotifId[];

const REVERSE_FILE_MOTIFS = [
  'two-ended-file',
  'mirror-swap',
  'inward-squeeze',
] as const satisfies readonly SceneMotifId[];

const INORDER_ITERATOR_MOTIFS = [
  'paused-walk',
  'left-spine',
  'resumable-cursor',
] as const satisfies readonly SceneMotifId[];

const STREAM_PALINDROME_MOTIFS = [
  'streamed-mirror',
  'mirror-pair-read',
  'one-pass-only',
] as const satisfies readonly SceneMotifId[];

export const STREAM_SCENE_ENTRIES_PART_1 = [
  {
    problem: requireStreamProblem('file-line-iterator-core'),
    eyebrow: 'The read happens early',
    method: 'Buffered scan · hasNext fetches, next hands over',
    accent: 'amber',
    requiredMotifIds: LINE_ITERATOR_MOTIFS,
    samples: [
      {
        id: 'line-iter-fill-to-newline',
        title: 'Fill To Newline',
        trigger: 'Scan first, hand over after',
        story:
          'Reading hello⏎world the buffered scoop drags bytes forward until it meets the newline at index five, hands hello over as one line, and leaves world sitting in the tin for the call that comes next.',
        art: drawn({
          archetype: 'rail',
          caption: 'fill to the newline',
          // The bytes of "hello\nworld"; 0 marks the separator byte.
          values: [1, 1, 1, 1, 1, 0, 1, 1, 1, 1, 1],
          labels: ['h', 'e', 'l', 'l', 'o', '⏎', 'w', 'o', 'r', 'l', 'd'],
          marks: [5],
          cursors: [
            { at: 0, label: 'buffer head', tone: 'read' },
            { at: 5, label: '⏎ closes it', tone: 'write' },
          ],
          band: { from: 0, to: 4, label: 'one Scan() = one line' },
          note: 'Text() = hello',
        }),
        motifIds: [...LINE_ITERATOR_MOTIFS, 'read-scout'],
      },
      {
        id: 'line-iter-parked-line',
        title: 'Parked Line',
        trigger: 'Two hasNext calls, one line',
        story:
          'With alpha already handed over, hasNext runs Scan once, parks beta in the tin and answers true, so a second hasNext reports true off that same parked beta rather than scan again and swallow gamma.',
        art: drawn({
          archetype: 'queue',
          caption: 'one line parked in the tin',
          // The three lines of "alpha\nbeta\ngamma", front first.
          values: [1, 2, 3],
          labels: ['alpha', 'beta', 'gamma'],
          marks: [0],
          focus: 1,
          cursors: [{ at: 1, label: 'already fetched', tone: 'read' }],
          band: { label: 'beta is read but not yet returned' },
          note: 'hasNext = true',
        }),
        motifIds: [...LINE_ITERATOR_MOTIFS, 'protected-unread'],
      },
      {
        id: 'line-iter-scanned-twice',
        title: 'Scanned Twice',
        trigger: 'Scan in both? Lines vanish',
        story:
          'With Scan inside both methods, hasNext eats alpha, next eats beta and prints it, the second hasNext eats gamma, and the last next finds nothing, so a three-line file prints beta and one empty string.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'two Scans per turn',
          // Top lane: the four calls the loop makes. Bottom lane: the line each
          // call actually consumed.
          values: [1, 2, 3, 4],
          labels: ['hasNext', 'next', 'hasNext', 'next'],
          secondary: [1, 2, 3, 4],
          secondaryLabels: ['alpha', 'beta', 'gamma', '""'],
          // Only the two next() calls print, and only what they happened to eat.
          marks: [1, 3],
          secondaryMarks: [1, 3],
          cursors: [{ at: 1, label: 'prints beta', tone: 'write', lane: 'bottom', step: 0 }],
          band: { from: 0, to: 3 },
          note: 'alpha and gamma lost',
        }),
        motifIds: [...LINE_ITERATOR_MOTIFS, 'read-scout', 'protected-unread'],
      },
    ],
  },
  {
    problem: requireStreamProblem('prep-streams-io-count-words-in-file'),
    eyebrow: 'Blanks are free',
    method: 'ScanWords · one tick per Scan hit',
    accent: 'ice',
    requiredMotifIds: WORD_COUNT_MOTIFS,
    samples: [
      {
        id: 'word-count-shaken-loose',
        title: 'Words Shaken Loose',
        trigger: 'Blanks skipped, run opened',
        story:
          'Walking hello world foo the split function skips the blank at index five, opens a new run at w, and closes it at the blank at index eleven, so the second Scan hands over exactly the word world.',
        art: drawn({
          archetype: 'rail',
          caption: 'whitespace, then a run',
          // The bytes of "hello world foo"; 0 marks a whitespace byte.
          values: [1, 1, 1, 1, 1, 0, 1, 1, 1, 1, 1, 0, 1, 1, 1],
          labels: ['h', 'e', 'l', 'l', 'o', '␣', 'w', 'o', 'r', 'l', 'd', '␣', 'f', 'o', 'o'],
          marks: [5, 11],
          cursors: [{ at: 6, label: 'Scan #2 opens', tone: 'read', step: 1 }],
          band: { from: 6, to: 10, label: 'token 2 of 3' },
          note: 'count = 3',
        }),
        motifIds: [...WORD_COUNT_MOTIFS, 'line-buffer', 'maximal-run'],
      },
      {
        id: 'word-count-three-ticks',
        title: 'Three Ticks',
        trigger: 'Count Scan hits, not bytes',
        story:
          'Three Scan hits on hello world foo raise the tally to three and four hits on one two three four raise it to four, while the tokens themselves are dropped the instant they are counted.',
        art: drawn({
          archetype: 'tally',
          caption: 'one tick per Scan hit',
          // A census of two files, one column each.
          values: [3, 4],
          labels: ['hello world foo', 'one two three four'],
          marks: [0],
          band: { from: 0, to: 1 },
          note: 'the text is discarded',
        }),
        motifIds: [...WORD_COUNT_MOTIFS, 'spent-tally'],
      },
      {
        id: 'word-count-empty-field',
        title: 'Empty Field',
        trigger: 'Split on " "? Empty fields count',
        story:
          'On hello␣␣world the word split hands over two tokens while strings.Split on a single space hands over three, the middle one an empty string, so the counter answers 3 for a two-word file.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'two spaces, three fields',
          // Top lane: what ScanWords yields. Bottom lane: what Split yields.
          values: [1, 1],
          labels: ['hello', 'world'],
          secondary: [1, 0, 1],
          secondaryLabels: ['hello', '', 'world'],
          marks: [0, 1],
          secondaryMarks: [0, 2],
          cursors: [{ at: 1, label: 'empty field', tone: 'pivot', lane: 'bottom', step: 0 }],
          band: { from: 0, to: 1 },
          note: 'Split answers 3',
        }),
        motifIds: [...WORD_COUNT_MOTIFS, 'blank-token-filter'],
      },
    ],
  },
  {
    problem: requireStreamProblem('prep-streams-io-add-spaces-around-parentheses-in'),
    eyebrow: 'One space, never two',
    method: 'String builder · prevSpace guards every pad',
    accent: 'amber',
    requiredMotifIds: PAREN_PAD_MOTIFS,
    samples: [
      {
        id: 'paren-pad-both-sides',
        title: 'Pad Both Sides',
        trigger: 'Paren? Space, paren, space',
        story:
          'Scanning (a(b)c) the bench copies a and b straight across and pads each paren — the opening one only on its right, since prevSpace starts true — so once the b at source index three is consumed the buffer reads ( a ( b and the write head waits on slot seven.',
        art: drawn({
          archetype: 'crane',
          caption: 'pad, then pad again',
          // Destination buffer: written so far, then blank slots up to the 14 bytes the
          // untrimmed output needs. 0 marks a space; prevSpace starts true, so nothing is
          // padded in front of the opening paren.
          values: [1, 0, 1, 0, 1, 0, 1, 0, 0, 0, 0, 0, 0, 0],
          labels: ['(', '␣', 'a', '␣', '(', '␣', 'b', '', '', '', '', '', '', ''],
          marks: [0, 4],
          hollowMarks: [7, 8, 9, 10, 11, 12, 13],
          // Source: the characters of "(a(b)c)"; the parens are the ones that pad.
          secondary: [1, 1, 1, 1, 1, 1, 1],
          secondaryLabels: ['(', 'a', '(', 'b', ')', 'c', ')'],
          secondaryMarks: [0, 2, 4, 6],
          cursors: [{ at: 7, label: 'write head', tone: 'write' }],
          note: 'b just consumed',
        }),
        motifIds: [...PAREN_PAD_MOTIFS, 'write-boundary'],
      },
      {
        id: 'paren-pad-trim-the-ends',
        title: 'Trim The Ends',
        trigger: 'Trim the ends, not the middle',
        story:
          'The finished buffer for (a(b)c) reads ( a ( b ) c )␣ — prevSpace started true, so nothing was padded in front, but the last paren left one stray space behind, and trimming only the ends, never the middle, yields ( a ( b ) c ).',
        art: drawn({
          archetype: 'rail',
          caption: 'trim only the ends',
          // The untrimmed output; 0 marks a space the builder wrote.
          values: [1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0],
          labels: ['(', '␣', 'a', '␣', '(', '␣', 'b', '␣', ')', '␣', 'c', '␣', ')', '␣'],
          marks: [0, 4, 8, 12],
          hollowMarks: [13],
          cursors: [{ at: 13, label: 'stray', tone: 'right', step: -1 }],
          band: { from: 0, to: 12, label: 'TrimSpace keeps exactly this' },
          note: '( a ( b ) c )',
        }),
        motifIds: [...PAREN_PAD_MOTIFS, 'maximal-run'],
      },
      {
        id: 'paren-pad-doubled-gap',
        title: 'Doubled Gap',
        trigger: 'Check prevSpace before padding',
        story:
          'Padding () unconditionally writes a space after the ( and another before the ), so the trimmed output carries a two-space gap, while the guarded builder finds prevSpace still true after the ( and writes no second space.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'two spaces where one belongs',
          // Top lane: the unguarded output for "()". Bottom lane: the guarded one.
          values: [1, 0, 0, 1],
          labels: ['(', '␣', '␣', ')'],
          secondary: [1, 0, 1],
          secondaryLabels: ['(', '␣', ')'],
          marks: [1, 2],
          secondaryMarks: [1],
          cursors: [{ at: 2, label: 'second space', tone: 'pivot', step: 0 }],
          band: { from: 1, to: 2 },
          note: '(()) → (  (  )  )',
        }),
        motifIds: [...PAREN_PAD_MOTIFS, 'maximal-run', 'write-boundary'],
      },
    ],
  },
  {
    problem: requireStreamProblem('prep-streams-io-reverse-content-of-file-in-place'),
    eyebrow: 'Both ends, one file',
    method: 'Byte slice · two ends walking inward',
    accent: 'ice',
    requiredMotifIds: REVERSE_FILE_MOTIFS,
    samples: [
      {
        id: 'rev-file-outer-pair-trades',
        title: 'Outer Pair Trades',
        trigger: 'Two ends, swap and step in',
        story:
          'Reversing hello the two readers sit on h and o, trade them, and step inward, so after one swap the buffer already reads o e l l h with only the middle three bytes still owed.',
        art: drawn({
          archetype: 'window',
          caption: 'swap the outer pair',
          // The five bytes of "hello" before the first swap.
          values: [1, 1, 1, 1, 1],
          labels: ['h', 'e', 'l', 'l', 'o'],
          marks: [0, 4],
          motion: 'inward',
          cursors: [
            { at: 0, label: 'left', tone: 'left', step: 1 },
            { at: 4, label: 'right', tone: 'right', step: -1 },
          ],
          band: { from: 0, to: 4, label: 'while left < right' },
          note: 'hello → olleh',
        }),
        motifIds: [...REVERSE_FILE_MOTIFS, 'pointer-penguins'],
      },
      {
        id: 'rev-file-middle-sits-still',
        title: 'Middle Sits Still',
        trigger: 'Odd length? Middle stays put',
        story:
          'Once the readers meet on the middle l of olleh, four bytes are already final and that center byte has never been traded with anything, because a run of odd length has no partner for its middle.',
        art: drawn({
          archetype: 'rail',
          caption: 'the middle byte never moves',
          // "hello" fully reversed; 1 marks a byte that took part in a swap.
          values: [1, 1, 0, 1, 1],
          labels: ['o', 'l', 'l', 'e', 'h'],
          marks: [0, 1, 3, 4],
          hollowMarks: [2],
          cursors: [{ at: 2, label: 'left = right', tone: 'pivot', step: 0 }],
          band: { from: 2, to: 2, label: 'never swapped' },
          note: 'n/2 swaps, n odd',
        }),
        motifIds: [...REVERSE_FILE_MOTIFS, 'one-pass-only'],
      },
      {
        id: 'rev-file-swapped-back',
        title: 'Swapped Back',
        trigger: 'Stop at n/2 or undo it all',
        story:
          'Letting i run the whole length of abcd swaps a with d and b with c, then swaps c back with b and d back with a, so the file is written out as abcd while the half-length loop would have written dcba.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'four swaps undo two',
          // Top lane: what the full-length loop writes back. Bottom: the half loop.
          values: [1, 1, 1, 1],
          labels: ['a', 'b', 'c', 'd'],
          secondary: [1, 1, 1, 1],
          secondaryLabels: ['d', 'c', 'b', 'a'],
          marks: [0, 3],
          secondaryMarks: [0, 3],
          cursors: [{ at: 2, label: 'swapped twice', tone: 'pivot', step: 0 }],
          band: { from: 0, to: 3 },
          note: 'file unchanged',
        }),
        motifIds: [...REVERSE_FILE_MOTIFS, 'double-reversal'],
      },
    ],
  },
  {
    problem: requireStreamProblem('prep-streams-io-binary-tree-in-order-iterator'),
    eyebrow: 'A walk left standing',
    method: 'Left-spine stack · pop, then dive right',
    accent: 'amber',
    requiredMotifIds: INORDER_ITERATOR_MOTIFS,
    samples: [
      {
        id: 'inorder-iter-left-spine-stacked',
        title: 'Left Spine Stacked',
        trigger: 'Push lefts until nil, then wait',
        story:
          'The constructor over [4,2,6,1,3,5,7] pushes 4, then 2, then 1 and stops at the missing left child, so three ancestors stand frozen on the stack and not one value has been emitted yet.',
        art: drawn({
          archetype: 'binary-tree',
          caption: 'the left spine, stacked',
          values: [4, 2, 6, 1, 3, 5, 7],
          labels: ['4', '2', '6', '1', '3', '5', '7'],
          // Parent index per node; the root points at itself.
          secondary: [0, 0, 0, 1, 1, 2, 2],
          marks: [0, 1, 3],
          focus: 3,
          cursors: [{ at: 3, label: 'top of stack', tone: 'read' }],
          band: { label: 'ctor pushed 4, 2, 1' },
          note: 'nothing emitted yet',
        }),
        motifIds: [...INORDER_ITERATOR_MOTIFS, 'call-stack-frames'],
      },
      {
        id: 'inorder-iter-pop-then-dive',
        title: 'Pop Then Dive',
        trigger: 'Pop, then stack the right’s lefts',
        story:
          'next() pops 2, and before handing it back it pushes the left spine of 2’s right child, so the pile now reads 4 under 3 and the following call is already guaranteed to produce 3.',
        art: drawn({
          archetype: 'stack',
          caption: 'pop, then dive right',
          // Emitted so far, as bars: 1 then 2.
          values: [1, 2],
          marks: [0, 1],
          // The pile that is left standing, bottom to top.
          secondary: [4, 3],
          secondaryLabels: ['stack'],
          cursors: [{ at: 1, label: 'just popped', tone: 'write', step: 0 }],
          note: '3 is next, guaranteed',
        }),
        motifIds: [...INORDER_ITERATOR_MOTIFS, 'amortized-once', 'visit-between-children'],
      },
      {
        id: 'inorder-iter-lost-five',
        title: 'The Lost Five',
        trigger: 'Push the spine, not the child',
        story:
          'Stacking the right child 6 instead of its left spine skips 5 completely, so the sorted line comes out 1, 2, 3, 4, 6, 7 and the smallest value in the right subtree is never emitted at all.',
        art: drawn({
          archetype: 'rail',
          caption: 'the order loses 5',
          // What the buggy iterator actually emits, in order.
          values: [1, 2, 3, 4, 6, 7],
          labels: ['1', '2', '3', '4', '6', '7'],
          marks: [0, 1, 2, 3],
          cursors: [{ at: 4, label: '5 skipped', tone: 'pivot', step: 0 }],
          band: { from: 4, to: 5, label: '6 and 7 arrive without 5' },
          note: 'six of seven nodes',
        }),
        motifIds: [...INORDER_ITERATOR_MOTIFS, 'protected-unread'],
      },
    ],
  },
  {
    problem: requireStreamProblem('prep-streams-io-check-palindrome-in-stream'),
    eyebrow: 'The mirror arrives last',
    method: 'Buffer, then two pointers · judge only in isPalindrome()',
    accent: 'ice',
    requiredMotifIds: STREAM_PALINDROME_MOTIFS,
    samples: [
      {
        id: 'pal-stream-letters-join-back',
        title: 'Letters Join Back',
        trigger: 'Letter arrives? Store, do not judge',
        story:
          'The four letters a, b, c, c of abccba join the back of the buffer without a single comparison, because until the stream ends and isPalindrome() is called it might still stop here and pair that second c with the opening a rather than with the c beside it.',
        art: drawn({
          archetype: 'queue',
          caption: 'letters join the back',
          values: [1, 2, 3, 4, 5, 6],
          labels: ['a', 'b', 'c', 'c', 'b', 'a'],
          marks: [0, 1, 2, 3],
          focus: 3,
          cursors: [{ at: 3, label: 'letter(c)', tone: 'write', step: 0 }],
          band: { from: 0, to: 3, label: 'buffered, no verdict' },
          note: 'n still unknown',
        }),
        motifIds: [...STREAM_PALINDROME_MOTIFS, 'leftover-buffer'],
      },
      {
        id: 'pal-stream-crossing-yes',
        title: 'Crossing Yes',
        trigger: 'isPalindrome() walks in from both ends',
        story:
          'In isPalindrome() one reader stands on the first a of abccba and one on the last, they match and step inward onto b and b, then onto c and c, and the crossing with no mismatch behind them is the true.',
        art: drawn({
          archetype: 'window',
          caption: 'mirrored pairs match',
          values: [1, 1, 1, 1, 1, 1],
          labels: ['a', 'b', 'c', 'c', 'b', 'a'],
          marks: [0, 5],
          motion: 'inward',
          cursors: [
            { at: 0, label: 'left a', tone: 'left', step: 1 },
            { at: 5, label: 'right a', tone: 'right', step: -1 },
          ],
          band: { from: 0, to: 5, label: 'pair (i, n − 1 − i)' },
          note: 'true on the crossing',
        }),
        motifIds: [...STREAM_PALINDROME_MOTIFS, 'inward-squeeze', 'drain-at-end'],
      },
      {
        id: 'pal-stream-judged-too-soon',
        title: 'Judged Too Soon',
        trigger: 'No mirror until the stream ends',
        story:
          'Judging every prefix as it arrives turns abccba down at its second letter, because ab is no palindrome, although that b’s real partner is the fifth letter, still on its way, and the finished stream reads the same both ways.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'judged at the second letter',
          // Top lane: the prefix a prefix-judging reader has seen. Bottom lane: the whole
          // stream, where the b's real partner sits at index 4.
          values: [1, 2],
          labels: ['a', 'b'],
          secondary: [1, 2, 3, 3, 2, 1],
          secondaryLabels: ['a', 'b', 'c', 'c', 'b', 'a'],
          marks: [1],
          secondaryMarks: [4],
          cursors: [
            { at: 1, label: 'ab fails', tone: 'read', step: 0 },
            { at: 4, label: 'real partner', tone: 'pivot', lane: 'bottom', step: 0 },
          ],
          band: { from: 0, to: 1 },
          note: 'false on abccba',
        }),
        motifIds: [...STREAM_PALINDROME_MOTIFS, 'read-scout'],
      },
    ],
  },
] as const satisfies readonly SceneBookEntry[];
