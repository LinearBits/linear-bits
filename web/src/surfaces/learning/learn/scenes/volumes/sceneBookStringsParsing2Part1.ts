import type { SceneMotifId } from '../sceneMotifs';
import { requireStringProblemB } from '../problems/sceneStringProblemsB';
import { drawn, type SceneBookEntry } from '../sceneBookTypes';

const WORD_WRAP_MOTIFS = [
  'named-state',
  'fill-order',
  'bounded-lookback',
] as const satisfies readonly SceneMotifId[];

const FIND_AND_REPLACE_MOTIFS = [
  'hash-brown-map',
  'original-index-frame',
  'read-scout',
] as const satisfies readonly SceneMotifId[];

const LONGEST_HAPPY_MOTIFS = [
  'frequency-ledger',
  'spent-tally',
  'doubled-tail-guard',
] as const satisfies readonly SceneMotifId[];

const MIN_TIME_DIFFERENCE_MOTIFS = [
  'sorted-rails',
  'wrap-seam',
  'running-best',
] as const satisfies readonly SceneMotifId[];

const ROPE_COLORFUL_MOTIFS = [
  'maximal-run',
  'open-run',
  'drain-at-end',
] as const satisfies readonly SceneMotifId[];

const REVERSE_WORDS_MOTIFS = [
  'mirror-swap',
  'double-reversal',
  'drain-at-end',
] as const satisfies readonly SceneMotifId[];

export const STRING_SCENE_ENTRIES_PARSING2_PART_1 = [
  {
    problem: requireStringProblemB('prep-strings-word-wrap'),
    eyebrow: 'Square the slack',
    method: 'Suffix table · pack, score, cut',
    accent: 'ice',
    requiredMotifIds: WORD_WRAP_MOTIFS,
    samples: [
      {
        id: 'word-wrap-fit-then-break',
        title: 'Fit Then Break',
        trigger: 'Extend the line while it still fits',
        story:
          'Each cell answers one question — the cheapest wrap of the words from here — and needs the answers for later words, so the table fills from the right, while each candidate line keeps taking words only as far as the width allows.',
        art: drawn({
          archetype: 'rail',
          caption: 'how far the line reaches',
          // words a, b, c, d at width 5: "a b c" packs to exactly 5, so d cannot join.
          values: [1, 2, 3, 4],
          labels: ['a', 'b', 'c', 'd'],
          marks: [0, 1, 2],
          cursors: [{ at: 3, label: 'd overflows', tone: 'pivot' }],
          band: { from: 0, to: 2, label: 'a b c packs to exactly 5' },
          note: 'width 5',
        }),
        motifIds: WORD_WRAP_MOTIFS,
      },
      {
        id: 'word-wrap-free-tail-line',
        title: 'Free Tail',
        trigger: 'Last line pays nothing for slack',
        story:
          'Three candidate cuts answer one cell’s question, each reaching only as far as the width allows, and the cut that ends on the final word is the free last line, whose slack costs nothing, so dp[1] keeps that cut at cost 0.',
        art: drawn({
          archetype: 'skyline',
          caption: 'three cuts, one free',
          // dp[1]: "b" costs 16 + dp[2], "b c" costs 4 + dp[3], "b c d" is the last line, so 0.
          values: [16, 4, 0],
          labels: ['b', 'b c', 'b c d'],
          marks: [2],
          bandFit: 'enclose',
          band: { from: 0, to: 2, label: 'costs for the line starting at b' },
          note: 'dp[1] = 0',
        }),
        motifIds: [...WORD_WRAP_MOTIFS, 'free-last-line'],
      },
      {
        id: 'word-wrap-back-then-forward',
        title: 'Back Then Forward',
        trigger: 'Fill backward, emit forward',
        story:
          'Filled from the right, every cell is final once its candidates are tried, so walking the recorded cuts forward from the first word emits lines whose reach never exceeds the width.',
        art: drawn({
          archetype: 'sweep',
          returnSweep: 'fill back',
          caption: 'fill back, emit forward',
          // dp[3] is written first and every cell costs 0 at width 5, so the
          // recorded cuts read forward as "a b c" then the free last line "d".
          values: [0, 0, 0, 0],
          labels: ['dp0', 'dp1', 'dp2', 'dp3'],
          marks: [0],
          cursors: [{ at: 3, label: 'written first', tone: 'read' }],
          band: { from: 0, to: 3, label: 'emit forward from dp0' },
          note: 'lines: a b c | d',
        }),
        motifIds: [...WORD_WRAP_MOTIFS, 'sealed-cell'],
      },
    ],
  },
  {
    problem: requireStringProblemB('prep-strings-find-and-replace-in-string'),
    eyebrow: 'Indices stay original',
    method: 'Index map · copy one or jump a source',
    accent: 'amber',
    requiredMotifIds: FIND_AND_REPLACE_MOTIFS,
    samples: [
      {
        id: 'find-and-replace-index-map',
        title: 'Map First',
        trigger: 'One entry per original index',
        story:
          'Every replacement whose source really appears in the untouched original is filed in a map under its index, so the reading scout meets index two already knowing what to write and how far to jump.',
        art: drawn({
          archetype: 'cubbies',
          caption: 'index to replacement',
          // "abcd" with 0 → a/eee and 2 → cd/ffff.
          values: [1, 2, 3, 4],
          labels: ['a', 'b', 'c', 'd'],
          secondary: [2],
          secondaryLabels: ['cd → ffff'],
          marks: [2, 3],
          focus: 2,
          band: { label: 'map: 0 → a/eee, 2 → cd/ffff' },
          note: 'unsorted is fine',
        }),
        motifIds: FIND_AND_REPLACE_MOTIFS,
      },
      {
        id: 'find-and-replace-hit-jumps',
        title: 'Hit Jumps',
        trigger: 'A match skips the whole source',
        story:
          'The map already vouched that the original spells cd at index two, so the scout appends ffff to the fresh buffer the answer is built in and jumps two positions, past the whole source in the untouched original.',
        art: drawn({
          archetype: 'rail',
          caption: 'a hit jumps the source',
          values: [1, 2, 3, 4],
          labels: ['a', 'b', 'c', 'd'],
          marks: [2, 3],
          cursors: [{ at: 2, label: 'i jumps 2', tone: 'left' }],
          band: { from: 2, to: 3, label: 'cd leaves as ffff' },
          note: 'i: 2 → 4',
        }),
        motifIds: [...FIND_AND_REPLACE_MOTIFS, 'rebuilt-output'],
      },
      {
        id: 'find-and-replace-two-clocks',
        title: 'Two Clocks',
        trigger: 'Output position drifts from input',
        story:
          'A miss appends one character and steps once while a hit jumps a whole source, so the fresh buffer runs ahead of the scout, and the map still keys the indices of the untouched original.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'input clock, output clock',
          // "abcd" → "eeebffff": input index 1 lands at output 3, input 2 at output 4.
          values: [1, 2, 3, 4],
          labels: ['a', 'b', 'c', 'd'],
          secondary: [1, 2, 3, 4, 5, 6, 7, 8],
          secondaryLabels: ['e', 'e', 'e', 'b', 'f', 'f', 'f', 'f'],
          marks: [1, 2],
          secondaryMarks: [3, 4],
          cursors: [
            { at: 1, label: 'i = 1', tone: 'left' },
            { at: 3, label: 'out 3', tone: 'write', lane: 'bottom' },
          ],
          note: 'eeebffff',
        }),
        motifIds: [...FIND_AND_REPLACE_MOTIFS, 'rebuilt-output'],
      },
    ],
  },
  {
    problem: requireStringProblemB('prep-strings-longest-happy-string'),
    eyebrow: 'No triples allowed',
    method: 'Letter piles · spend the biggest legal one',
    accent: 'ice',
    requiredMotifIds: LONGEST_HAPPY_MOTIFS,
    samples: [
      {
        id: 'longest-happy-three-piles',
        title: 'Three Piles',
        trigger: 'Re-sort the counts every round',
        story:
          'The tally board holds seven c against one a and one b, and the biggest pile drives the answer: c is emitted first and struck off its own count as it goes, while the two scarce letters are the spacers that keep any letter from sitting three deep.',
        art: drawn({
          archetype: 'tally',
          caption: 'the stock on hand',
          // a = 1, b = 1, c = 7 builds the length-8 "ccaccbcc".
          values: [7, 1, 1],
          labels: ['c', 'a', 'b'],
          marks: [0],
          band: { from: 0, to: 2 },
          note: 're-sort each round',
        }),
        motifIds: [...LONGEST_HAPPY_MOTIFS, 'busiest-anchor'],
      },
      {
        id: 'longest-happy-doubled-tail',
        title: 'Doubled Tail',
        trigger: 'Two is legal, three is not',
        story:
          'With cc already at the tail that letter is barred while it sits twice, so the tally board’s scarce a is emitted and struck off as a spacer, and the c stock resumes right after it.',
        art: drawn({
          archetype: 'rail',
          caption: 'the last two decide',
          // The result so far is "cc"; a is appended, then c resumes: "ccacc".
          values: [1, 2, 3, 4, 5],
          labels: ['c', 'c', 'a', 'c', 'c'],
          marks: [0, 1],
          cursors: [{ at: 2, label: 'a spacer', tone: 'write' }],
          band: { from: 0, to: 1, label: 'two is legal, three is not' },
          note: 'then c again',
        }),
        motifIds: LONGEST_HAPPY_MOTIFS,
      },
      {
        id: 'longest-happy-stranded-stock',
        title: 'Stranded Stock',
        trigger: 'No spacer left, so the run dies',
        story:
          'When the tally board shows seven c and nothing else, the biggest pile still drives the answer but has no spacer to break it, so c is barred the moment it sits twice and the walk stops at cc with five c never struck off.',
        art: drawn({
          archetype: 'scale',
          caption: 'stock against spacers',
          // a = 0, b = 0, c = 7 can only produce "cc".
          values: [7, 0],
          labels: ['c stock', 'spacers'],
          band: { label: 'spacing is what buys length' },
          note: 'answer "cc"',
        }),
        motifIds: [...LONGEST_HAPPY_MOTIFS, 'busiest-anchor'],
      },
    ],
  },
  {
    problem: requireStringProblemB('prep-strings-minimum-time-difference'),
    eyebrow: 'Midnight is a neighbor',
    method: 'Sorted minutes · sweep the circle',
    accent: 'amber',
    requiredMotifIds: MIN_TIME_DIFFERENCE_MOTIFS,
    samples: [
      {
        id: 'min-time-difference-day-circle',
        title: 'Day As Circle',
        trigger: 'The clock has no last entry',
        story:
          'Sorted into an ordered ring of minutes, the day has no true end, so the seam between the last time and the first is a neighbor the running best must see.',
        art: drawn({
          archetype: 'ring',
          caption: 'the day closes on itself',
          // ["23:59","00:00","06:30"] → sorted minutes 0, 390, 1439.
          values: [1, 2, 3],
          labels: ['00:00', '06:30', '23:59'],
          marks: [0, 2],
          cursors: [{ at: 2, label: '1439', tone: 'right' }],
          band: { from: 2, to: 0, label: 'wrap gap 1' },
          note: '1440 minutes',
        }),
        motifIds: MIN_TIME_DIFFERENCE_MOTIFS,
      },
      {
        id: 'min-time-difference-neighbours-only',
        title: 'Neighbors Only',
        trigger: 'Closest pair is adjacent once sorted',
        story:
          'Along the ordered line the running best only ever compares neighbors, since a non-adjacent pair spans the neighbor gaps between them and so is never narrower than any of those, and the seam pair was seeded before the sweep began.',
        art: drawn({
          archetype: 'rail',
          caption: 'sorted minutes in a line',
          values: [1, 2, 3],
          labels: ['0', '390', '1439'],
          marks: [0, 1],
          cursors: [{ at: 1, label: 'gap 390', tone: 'read' }],
          band: { from: 0, to: 1, label: 'adjacent pairs only' },
          note: 'best still 1',
        }),
        motifIds: MIN_TIME_DIFFERENCE_MOTIFS,
      },
      {
        id: 'min-time-difference-three-gaps',
        title: 'Three Gaps',
        trigger: 'The wrap is a gap too',
        story:
          'Three sorted times give three gaps, and the smallest is the seam across midnight, so a running best that never counts that wrap answers 390 instead of one.',
        art: drawn({
          archetype: 'skyline',
          caption: 'the seam is smallest',
          values: [390, 1049, 1],
          labels: ['0→390', '390→1439', 'wrap'],
          marks: [2],
          bandFit: 'enclose',
          band: { from: 0, to: 2, label: 'the smallest of the three' },
          note: 'answer 1',
        }),
        motifIds: MIN_TIME_DIFFERENCE_MOTIFS,
      },
    ],
  },
  {
    problem: requireStringProblemB('prep-strings-minimum-time-to-make-rope-colorful'),
    eyebrow: 'One survivor per run',
    method: 'Color runs · pay all but the max',
    accent: 'ice',
    requiredMotifIds: ROPE_COLORFUL_MOTIFS,
    samples: [
      {
        id: 'rope-colorful-run-keeps-one',
        title: 'Run Keeps One',
        trigger: 'Pay the run minus its priciest',
        story:
          'Three red balloons stand as one block of equal neighbors, and the open run carries their color, their sum and the best time seen so far, so the block owes six minus three — a charge flushed only when the color changes or the input ends.',
        art: drawn({
          archetype: 'skyline',
          caption: 'keep the priciest balloon',
          // colours "aaa", times [3,1,2]: sum 6, max 3, pay 3.
          values: [3, 1, 2],
          labels: ['a', 'a', 'a'],
          marks: [0],
          bandFit: 'enclose',
          band: { from: 0, to: 2, label: 'sum 6 − max 3' },
          note: 'pay 3',
        }),
        motifIds: [...ROPE_COLORFUL_MOTIFS, 'running-best'],
      },
      {
        id: 'rope-colorful-not-the-neighbour',
        title: 'Not The Neighbor',
        trigger: 'Compare against the survivor',
        story:
          'The third balloon is weighed against the best time so far in the open run, not the neighbor already removed, and the block of equal neighbors only settles what it owes when the color changes or the input ends.',
        art: drawn({
          archetype: 'rail',
          caption: 'weigh against the survivor',
          values: [3, 1, 2],
          labels: ['3', '1', '2'],
          marks: [0],
          hollowMarks: [1],
          cursors: [{ at: 2, label: '2 vs max 3', tone: 'pivot' }],
          band: { from: 0, to: 2, label: 'one color, one survivor' },
          note: 'pay 3, not 2',
        }),
        motifIds: [...ROPE_COLORFUL_MOTIFS, 'running-best'],
      },
      {
        id: 'rope-colorful-last-run-flush',
        title: 'Last Run Flush',
        trigger: 'The final run has no successor',
        story:
          'Two blocks of equal reds sit either side of a blue: the first is closed by the color change, but the second is still the open run when the letters run out, so the end of input must flush what it owes.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'colors over their times',
          // colours a a b a a with times 1..5: pay (1+2−2) + 0 + (4+5−5) = 5.
          values: [1, 2, 3, 4, 5],
          labels: ['a', 'a', 'b', 'a', 'a'],
          secondary: [1, 2, 3, 4, 5],
          marks: [1, 4],
          secondaryMarks: [1, 4],
          cursors: [{ at: 4, label: 'flush after the loop', tone: 'write' }],
          band: { from: 3, to: 4 },
          note: 'pays 1 + 4 = 5',
        }),
        motifIds: ROPE_COLORFUL_MOTIFS,
      },
    ],
  },
  {
    problem: requireStringProblemB('prep-strings-reverse-words'),
    eyebrow: 'Reverse twice, in place',
    method: 'Buffer flip · then flip each span',
    accent: 'amber',
    requiredMotifIds: REVERSE_WORDS_MOTIFS,
    samples: [
      {
        id: 'reverse-words-buffer-flip',
        title: 'Buffer Flip',
        trigger: 'One flip puts the words in order',
        story:
          'The first turn of the plate: mirrored swaps close from both ends of the trimmed buffer until the words stand in final order, each span left backwards inside the spaces that bound it, the last one bounded by nothing but the buffer’s end.',
        art: drawn({
          archetype: 'sweep',
          returnSweep: 'reversed',
          caption: 'flip the whole buffer',
          // "the sky is" reversed once is "si yks eht": the words are already in order.
          values: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
          labels: ['s', 'i', '␣', 'y', 'k', 's', '␣', 'e', 'h', 't'],
          marks: [0, 1, 3, 4, 5, 7, 8, 9],
          hollowMarks: [2, 6],
          cursors: [{ at: 0, label: 'was last', tone: 'read' }],
          band: { from: 0, to: 9, label: 'one flip reverses everything' },
          note: 'words now in order',
        }),
        motifIds: REVERSE_WORDS_MOTIFS,
      },
      {
        id: 'reverse-words-span-unflips',
        title: 'Span Unflips',
        trigger: 'Each word flips back on its own',
        story:
          'On the second turn, between one space and the next lies a span whose two ends swap inward until it reads forward, and the span that ends at the buffer’s end is closed by that same final pass.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'un-flip one span',
          // The span 3…5 reads "yks" above and "sky" below: its two ends trade places.
          values: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
          labels: ['s', 'i', '␣', 'y', 'k', 's', '␣', 'e', 'h', 't'],
          secondary: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
          secondaryLabels: ['i', 's', '␣', 's', 'k', 'y', '␣', 't', 'h', 'e'],
          marks: [3, 5],
          secondaryMarks: [5, 3],
          cursors: [{ at: 3, label: 'span 3…5', tone: 'left' }],
          band: { from: 3, to: 5 },
          note: 'sky returns',
        }),
        motifIds: REVERSE_WORDS_MOTIFS,
      },
      {
        id: 'reverse-words-tail-span',
        title: 'Tail Span',
        trigger: 'The last span ends at the buffer',
        story:
          'The final span is bounded by the buffer’s end rather than by a space, so a second turn driven only by spaces never mirrors those three characters and eht survives into the answer — the buffer’s end must close the span too.',
        art: drawn({
          archetype: 'interval',
          caption: 'no space closes this span',
          values: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
          labels: ['s', 'i', '␣', 'y', 'k', 's', '␣', 'e', 'h', 't'],
          marks: [7, 8, 9],
          focus: 9,
          cursors: [{ at: 6, label: 'last space', tone: 'read' }],
          band: { from: 7, to: 9, label: 'the span with no closing space' },
          note: 'flush it too',
        }),
        motifIds: REVERSE_WORDS_MOTIFS,
      },
    ],
  },
] as const satisfies readonly SceneBookEntry[];
