import { requireStreamProblem } from '../problems/sceneStreamProblems';
import type { SceneMotifId } from '../sceneMotifs';
import { drawn, type SceneBookEntry } from '../sceneBookTypes';

/**
 * The tape that never rewinds: input arrives once, in order, and larger than
 * the memory allowed to hold it. Every scene in this volume is about what stays
 * bounded while the tape runs — one line in the scoop, one token, k crates on
 * the dome, h frames on the stack — and about the moment the read actually
 * happens, which is almost never the moment the caller asks for it.
 */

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

const RATE_LIMITER_MOTIFS = [
  'token-bucket',
  'charged-elapsed-time',
  'one-pass-only',
] as const satisfies readonly SceneMotifId[];

const KTH_LARGEST_MOTIFS = [
  'bounded-keep',
  'kth-guard',
  'bounded-heap',
] as const satisfies readonly SceneMotifId[];

const MEDIAN_STREAM_MOTIFS = [
  'two-heaps',
  'two-pan-split',
  'cross-then-balance',
] as const satisfies readonly SceneMotifId[];

const MERGE_STREAMS_MOTIFS = [
  'k-way-merge',
  'one-head-per-list',
  'refill-same-lane',
] as const satisfies readonly SceneMotifId[];

const CLEAN_DIRS_MOTIFS = [
  'recursive-descent',
  'post-order-visit',
  'directory-listing',
] as const satisfies readonly SceneMotifId[];

const BIG_FILES_MOTIFS = [
  'size-filter',
  'recursive-descent',
  'one-pass-only',
] as const satisfies readonly SceneMotifId[];

/** Streams and IO: read once, hold little, and answer from what you kept. */
export const STREAM_SCENE_ENTRIES = [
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
  {
    problem: requireStreamProblem('prep-streams-io-rate-limiter-iterator'),
    eyebrow: 'Coins accrue, items spend',
    method: 'Token bucket · refill by clock, spend by item',
    accent: 'amber',
    requiredMotifIds: RATE_LIMITER_MOTIFS,
    samples: [
      {
        id: 'rate-limit-refilling-jar',
        title: 'Refilling Jar',
        trigger: 'Refill by the clock, cap at burst',
        story:
          'The jar starts full with two coins at burst two, gains one coin per second of measured elapsed time, and refuses to hold a third, so item one leaves at once against a coin that was in the jar from the start.',
        art: drawn({
          archetype: 'capacity',
          caption: 'coins accrue, capped at two',
          // The two slots the bucket may hold at burst = 2.
          values: [1, 1],
          labels: ['coin', 'coin'],
          marks: [0],
          focus: 1,
          // The items queued behind, each wanting one coin.
          secondary: [1, 2, 3],
          secondaryLabels: ['wants a coin', 'wants a coin', 'wants a coin'],
          band: { label: 'burst = 2, rate = 1/s' },
          note: 'min() clamps the total',
        }),
        motifIds: [...RATE_LIMITER_MOTIFS, 'spare-capacity'],
      },
      {
        id: 'rate-limit-burst-then-rate',
        title: 'Burst Then Rate',
        trigger: 'Burst first, then one per rate',
        story:
          'With burst two and rate one, items 1 and 2 leave without waiting on coins already banked, item 3 spends the last one at 1.0 s, and item 4 sleeps half a second waiting for the jar to climb back to a single coin.',
        art: drawn({
          archetype: 'interval',
          caption: 'two free, then one per second',
          // The five released items laid on the clock, offered 0.5 s apart.
          values: [1, 2, 3, 4, 5],
          labels: ['1', '2', '3', '4', '5'],
          marks: [0, 1],
          cursors: [{ at: 3, label: 'sleeps 0.5 s', tone: 'pivot', step: 0 }],
          band: { from: 0, to: 1, label: 'burst leaves without waiting' },
          note: 'step = 0.5 s',
        }),
        motifIds: [...RATE_LIMITER_MOTIFS, 'cooldown-frame'],
      },
      {
        id: 'rate-limit-uncapped-backlog',
        title: 'Uncapped Backlog',
        trigger: 'Cap the total at burst',
        story:
          'After its burst is spent and the iterator idles ten seconds, a jar with no cap counts ten coins and fires the next five items in one instant, while min(burst, tokens + elapsed × rate) holds the same jar to two, so only two leave before the clock has to catch up.',
        art: drawn({
          archetype: 'tally',
          caption: 'ten seconds idle',
          // Coins the two versions hold after the same idle stretch.
          values: [10, 2],
          labels: ['no cap', 'capped at burst'],
          marks: [1],
          band: { from: 0, to: 1 },
          note: 'idle buys no backlog',
        }),
        motifIds: [...RATE_LIMITER_MOTIFS, 'bounded-counter'],
      },
    ],
  },
  {
    problem: requireStreamProblem('prep-streams-io-find-kth-largest-in-stream'),
    eyebrow: 'Keep k, forget the rest',
    method: 'Min-heap of size k · the root is the answer',
    accent: 'ice',
    requiredMotifIds: KTH_LARGEST_MOTIFS,
    samples: [
      {
        id: 'kth-stream-shelf-of-three',
        title: 'Shelf Of Three',
        trigger: 'Push, then pop if size beats k',
        story:
          'After 4, 5, 8, 2 and 9 have streamed past with k three, the dome holds 5, 8 and 9 with 5 at its root, while 4 and 2 lie outside it, each already beaten by three larger values.',
        art: drawn({
          archetype: 'heap',
          caption: 'keep three, drop the rest',
          // The min-heap of the k largest; index 0 is the root.
          values: [5, 8, 9],
          labels: ['5', '8', '9'],
          marks: [0],
          // What was evicted on the way here.
          secondary: [4, 2],
          secondaryLabels: ['4 out', '2 out'],
          cursors: [{ at: 0, label: 'kth largest', tone: 'read' }],
          band: { label: 'evicted, beaten by three' },
          note: 'root = 5',
        }),
        motifIds: [...KTH_LARGEST_MOTIFS, 'root-crate', 'discard-one-side'],
      },
      {
        id: 'kth-stream-root-reads-answer',
        title: 'Root Reads Answer',
        trigger: 'The root is the kth largest',
        story:
          'The five values 4, 5, 8, 2, 9 arrive one at a time and only three stay resident between adds, so when 9 lands it pushes 4 out and the answer to “third largest” moves from 4 to 5.',
        art: drawn({
          archetype: 'rail',
          caption: 'three resident of five',
          // The arrival order of the stream; hollow cells were evicted.
          values: [4, 5, 8, 2, 9],
          labels: ['4', '5', '8', '2', '9'],
          marks: [1, 2, 4],
          hollowMarks: [0, 3],
          cursors: [{ at: 4, label: '9 evicts 4', tone: 'write', step: 0 }],
          band: { from: 0, to: 4, label: 'five seen, three kept' },
          note: 'kth: 4 → 5',
        }),
        motifIds: [...KTH_LARGEST_MOTIFS, 'one-pass-only'],
      },
      {
        id: 'kth-stream-short-shelf',
        title: 'Short Shelf',
        trigger: 'Shelf not full? File anything',
        story:
          'With k three and only 4 and 5 filed, the shelf still has an empty slot, so add(2) must file the 2 even though it is below the root 4, and the third largest of 4, 5 and 2 is 2.',
        art: drawn({
          archetype: 'cubbies',
          caption: 'a shelf still short of k',
          // Three slots for k = 3; the third is still empty when 2 arrives.
          values: [4, 5, 0],
          labels: ['4', '5', ''],
          marks: [0, 1],
          focus: 2,
          secondary: [2],
          secondaryLabels: ['2 goes in'],
          cursors: [{ at: 2, label: 'empty slot', tone: 'write' }],
          band: { label: 'size 2 < k = 3, nothing to beat yet' },
          note: 'add(2) returns 2',
        }),
        motifIds: [...KTH_LARGEST_MOTIFS, 'root-crate'],
      },
    ],
  },
  {
    problem: requireStreamProblem('prep-streams-io-find-median-in-stream'),
    eyebrow: 'Two piles, one crown each',
    method: 'Two heaps · cross over, then even up',
    accent: 'amber',
    requiredMotifIds: MEDIAN_STREAM_MOTIFS,
    samples: [
      {
        id: 'stream-median-two-pans',
        title: 'Two Pans',
        trigger: 'Every low ≤ every high',
        story:
          'After 1, 2, 3, 4 and 5 the low pan carries 1, 2 and 3, one item more than the high pan’s 4 and 5, and every value on the left is smaller than every value on the right.',
        art: drawn({
          archetype: 'scale',
          caption: 'two pans, one apart',
          // Sizes of the two halves after five values.
          values: [3, 2],
          labels: ['low max-heap', 'high min-heap'],
          band: { label: 'sizes differ by at most one' },
          note: 'low carries the extra',
        }),
        motifIds: [...MEDIAN_STREAM_MOTIFS, 'root-crate'],
      },
      {
        id: 'median-stream-read-both-crowns',
        title: 'Read Both Crowns',
        trigger: 'Odd count? Read the low crown',
        story:
          'The low max-heap crowns itself with 3 and the high min-heap with 4, so with five values seen the odd count reads the median straight off the low crown as 3 and nothing beneath either root is touched.',
        art: drawn({
          archetype: 'heap',
          caption: 'read the two crowns',
          // The low max-heap: root 3, children 1 and 2.
          values: [3, 1, 2],
          labels: ['3', '1', '2'],
          marks: [0],
          // The high min-heap, standing beside it.
          secondary: [4, 5],
          secondaryLabels: ['4', '5'],
          cursors: [{ at: 0, label: 'median', tone: 'read' }],
          band: { label: 'high min-heap' },
          note: 'median = 3',
        }),
        motifIds: [...MEDIAN_STREAM_MOTIFS, 'root-crate', 'one-pass-only'],
      },
      {
        id: 'median-stream-crossed-halves',
        title: 'Crossed Halves',
        trigger: 'Never push by size alone',
        story:
          'Sending each new value to whichever heap is shorter leaves low holding 1, 3, 5 and high holding 2 and 4, so the low crown is 5 while the high crown is 2 and the median reads 5 instead of 3.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'the halves are out of order',
          // Top lane: the low half. Bottom lane: the high half.
          values: [1, 3, 5],
          labels: ['1', '3', '5'],
          secondary: [2, 4],
          secondaryLabels: ['2', '4'],
          marks: [2],
          // The two crowns the median is read off: low’s 5 and high’s 2.
          secondaryMarks: [0],
          cursors: [
            { at: 2, label: 'low crown 5', tone: 'pivot', step: 0 },
            { at: 0, label: 'high crown 2', tone: 'read', lane: 'bottom', step: 0 },
          ],
          band: { from: 0, to: 2 },
          note: 'reads 5, not 3',
        }),
        motifIds: [...MEDIAN_STREAM_MOTIFS, 'root-crate'],
      },
    ],
  },
  {
    problem: requireStreamProblem('prep-streams-io-merge-k-sorted-streams-in-one'),
    eyebrow: 'K taps, one glass',
    method: 'Min-heap of heads · refill the drained lane',
    accent: 'ice',
    requiredMotifIds: MERGE_STREAMS_MOTIFS,
    samples: [
      {
        id: 'merge-k-three-taps',
        title: 'Three Taps',
        trigger: 'One head per stream, heap the rest',
        story:
          'The heads 1, 2 and 3 of the three sorted streams sit in one dome, its root 1 is the smallest item anywhere among all nine values, and no stream ever needs more than that one item resident.',
        art: drawn({
          archetype: 'heap',
          caption: 'three taps, one glass',
          // One head per live stream.
          values: [1, 2, 3],
          labels: ['1', '2', '3'],
          marks: [0],
          secondary: [1],
          secondaryLabels: ['1 out'],
          cursors: [{ at: 0, label: 'global min', tone: 'read' }],
          band: { label: 'heap size = k, not total' },
          note: 'k = 3',
        }),
        motifIds: [...MERGE_STREAMS_MOTIFS, 'root-crate', 'sorted-rails'],
      },
      {
        id: 'merge-k-refill-the-lane',
        title: 'Refill The Lane',
        trigger: 'Pop, then refill the same lane',
        story:
          'Popping 1 from the row [1,4,7] pushes 4 from that same row straight back into the dome, so the tap that was drained is the tap that refills and the heap is back to exactly one head per stream.',
        art: drawn({
          archetype: 'grid',
          caption: 'refill the lane you drained',
          // One row per stream, read left to right.
          values: [1, 4, 7, 2, 5, 8, 3, 6, 9],
          labels: ['1', '4', '7', '2', '5', '8', '3', '6', '9'],
          columns: 3,
          marks: [0, 3, 6],
          focus: 0,
          // The successor that replaces the popped head, in its own row.
          secondaryMarks: [1],
          band: { label: 'pop row 0, push row 0' },
          note: 'output so far: 1',
        }),
        motifIds: [...MERGE_STREAMS_MOTIFS, 'sorted-rails'],
      },
      {
        id: 'merge-k-drained-dome',
        title: 'Drained Dome',
        trigger: 'No refill? The heap dies at k',
        story:
          'Popping without refilling drains the dome after exactly three pops, so the merged output stops at 1, 2, 3 and the six values 4 through 9 are never emitted even though every stream still holds items.',
        art: drawn({
          archetype: 'rail',
          caption: 'three pops, then silence',
          // The output slot by slot: three filled, six never written.
          values: [1, 2, 3, 0, 0, 0, 0, 0, 0],
          labels: ['1', '2', '3', '', '', '', '', '', ''],
          marks: [0, 1, 2],
          hollowMarks: [3, 4, 5, 6, 7, 8],
          cursors: [{ at: 3, label: 'heap empty', tone: 'pivot', step: 0 }],
          band: { from: 3, to: 8, label: '4 through 9 never emitted' },
          note: 'k pops, not total',
        }),
        motifIds: [...MERGE_STREAMS_MOTIFS, 'drain-at-end'],
      },
    ],
  },
  {
    problem: requireStreamProblem('prep-streams-io-clean-directories-recursively'),
    eyebrow: 'Deepest drawer first',
    method: 'Post-order walk · remove on the way out',
    accent: 'amber',
    requiredMotifIds: CLEAN_DIRS_MOTIFS,
    samples: [
      {
        id: 'clean-dirs-deepest-drawer-first',
        title: 'Deepest Drawer First',
        trigger: 'Recurse first, decide on the way out',
        story:
          'The walk descends root, then a, then b, and only at b — the deepest drawer, holding no files and no children — does it make its first decision, because a cannot be judged until b is gone.',
        art: drawn({
          archetype: 'binary-tree',
          caption: 'deepest drawer first',
          // Depth of each entry, as a directory tree read by parent index.
          values: [0, 1, 1, 2, 2],
          labels: ['root', 'a', 'keep', 'b', 'data.txt'],
          secondary: [0, 0, 0, 1, 2],
          marks: [3],
          focus: 3,
          cursors: [{ at: 3, label: 'empty → remove', tone: 'write' }],
          band: { label: 'a is judged only after b' },
          note: 'no decision above yet',
        }),
        motifIds: [...CLEAN_DIRS_MOTIFS, 'call-stack-frames'],
      },
      {
        id: 'clean-dirs-emptiness-climbs',
        title: 'Emptiness Climbs',
        trigger: 'Empty child empties the parent',
        story:
          'Removing b empties a, and removing a would empty root too were root not still holding keep and its data.txt, so exactly two directories go and the walk stops one level short of the top.',
        art: drawn({
          archetype: 'chain',
          caption: 'emptiness climbs the chain',
          // The root-to-b chain, deepest last.
          values: [1, 2, 3],
          labels: ['root', 'a', 'b'],
          marks: [1, 2],
          focus: 2,
          secondaryMarks: [1],
          cursors: [
            { at: 2, label: 'removed first', tone: 'write', step: 0 },
            { at: 1, label: 'now empty too', tone: 'pivot', step: 0 },
          ],
          band: { label: '2 removed, root survives on keep' },
          note: 'emptiness bubbles up',
        }),
        motifIds: [...CLEAN_DIRS_MOTIFS, 'subtree-return'],
      },
      {
        id: 'clean-dirs-judged-going-in',
        title: 'Judged Going In',
        trigger: 'Never judge a dir on the way in',
        story:
          'Checking emptiness before recursing looks at a while b is still sitting inside it, spares a on the strength of a child that is about to be deleted, and removes one directory where two were due.',
        art: drawn({
          archetype: 'binary-tree',
          caption: 'a survives its own child',
          // The same tree, judged pre-order: b goes, a is spared by a stale read.
          values: [1, 1, 1, 1],
          labels: ['root', 'a', 'b', 'keep'],
          secondary: [0, 0, 1, 0],
          marks: [2],
          focus: 1,
          cursors: [{ at: 1, label: 'still holds b', tone: 'pivot' }],
          band: { label: 'checked on the way in' },
          note: '1 removed, not 2',
        }),
        motifIds: [...CLEAN_DIRS_MOTIFS, 'subtree-return'],
      },
    ],
  },
  {
    problem: requireStreamProblem('prep-streams-io-find-files-size-larger-than-5m'),
    eyebrow: 'Sieve at the door',
    method: 'filepath.Walk · skip dirs, sieve by size, sort',
    accent: 'ice',
    requiredMotifIds: BIG_FILES_MOTIFS,
    samples: [
      {
        id: 'big-files-weigh-the-leaves',
        title: 'Weigh The Leaves',
        trigger: 'Directory? Skip. File? Weigh it',
        story:
          'The walk enters root and then logs/ without weighing either directory, weighs exact.bin, app.log, old.log and video.mp4 against 5 242 880 bytes, and keeps only app.log, one byte over, and video.mp4 at 7 MiB.',
        art: drawn({
          archetype: 'binary-tree',
          caption: 'weigh only the leaves',
          values: [1, 1, 1, 1, 1, 1],
          labels: ['root', 'exact.bin', 'logs/', 'app.log', 'old.log', 'video.mp4'],
          // Parent index of each entry; root points at itself.
          secondary: [0, 0, 0, 2, 2, 0],
          marks: [3, 5],
          focus: 3,
          cursors: [{ at: 1, label: '= 5 MiB, dropped', tone: 'pivot' }],
          band: { label: 'directories are entered, never weighed' },
          note: '2 matches',
        }),
        motifIds: [...BIG_FILES_MOTIFS, 'directory-listing'],
      },
      {
        id: 'big-files-only-paths-kept',
        title: 'Only Paths Kept',
        trigger: 'Keep the path, not the file',
        story:
          'Of the five entries walked, only two paths survive into the result slice, big.bin at 6 MiB and huge.zip at 10 MiB, and their 16 MiB of bytes are never read, while root, small.txt and medium.dat leave nothing behind.',
        art: drawn({
          archetype: 'rail',
          caption: 'walked five, kept two',
          // Size of each entry in MiB, rounded; 0 is the directory or the 1 KB file.
          values: [0, 0, 6, 3, 10],
          labels: ['root/', 'small.txt', 'big.bin', 'medium.dat', 'huge.zip'],
          marks: [2, 4],
          hollowMarks: [0, 1, 3],
          cursors: [
            { at: 0, label: 'dir, skipped', tone: 'pivot', step: 0 },
            { at: 3, label: '3 MiB, dropped', tone: 'read', step: 0 },
          ],
          note: '16 MiB never read',
        }),
        motifIds: [...BIG_FILES_MOTIFS, 'bounded-keep'],
      },
      {
        id: 'big-files-mb-versus-mib',
        title: 'MB Versus MiB',
        trigger: 'MB or MiB? Pick 1024',
        story:
          'A 5 200 000-byte log clears a threshold written as 5_000_000 but fails the real 5*1024*1024 = 5 242 880, so the two spellings of five megabytes disagree on it while both still keep the 6 MiB binary.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'the two thresholds disagree',
          // Top lane: verdicts under the decimal threshold. Bottom: under the binary one.
          values: [1, 1, 1],
          labels: ['4 900 000', '5 200 000', '6 291 456'],
          secondary: [1, 1, 1],
          secondaryLabels: ['4 900 000', '5 200 000', '6 291 456'],
          marks: [2, 1],
          secondaryMarks: [2],
          cursors: [
            { at: 1, label: 'decimal: yes', tone: 'pivot', step: 0 },
            { at: 1, label: 'binary: no', tone: 'read', lane: 'bottom', step: 0 },
          ],
          band: { from: 1, to: 2 },
          note: '5 242 880 is the line',
        }),
        motifIds: [...BIG_FILES_MOTIFS, 'feasibility-test'],
      },
    ],
  },
] as const satisfies readonly SceneBookEntry[];
