import { requireDpRefStateProblem } from '../problems/sceneDpRefStateProblems';
import type { SceneMotifId } from '../sceneMotifs';
import { drawn, type SceneBookEntry } from '../sceneBookTypes';

const MIN_DIFF_MOTIFS = [
  'meet-in-middle',
  'bitmask-slot',
  'count-as-index',
] as const satisfies readonly SceneMotifId[];

const VALID_PARENS_MOTIFS = [
  'sentinel-anchor',
  'index-not-value',
  'span-width',
] as const satisfies readonly SceneMotifId[];

const MAX_RECT_MOTIFS = [
  'histogram-row',
  'monotonic-stack',
  'span-width',
] as const satisfies readonly SceneMotifId[];

const RANGE_2D_MOTIFS = [
  'rect-corner-sum',
  'running-total',
  'padded-ends',
] as const satisfies readonly SceneMotifId[];

export const DP_REF_STATE_SCENE_ENTRIES_PART_2 = [
  {
    problem: requireDpRefStateProblem('imp-79-partition-array-into-two-arrays-to-minimize-sum-'),
    eyebrow: 'Halve it, then pair',
    method: 'Two halves · bucket by size, then search',
    accent: 'ice',
    requiredMotifIds: MIN_DIFF_MOTIFS,
    samples: [
      {
        id: 'mindiff-both-halves',
        title: 'Buckets By Size',
        trigger: 'Size k left needs size n−k right',
        story:
          'The four numbers split into halves [3, 9] and [7, 3], each half lists all four of its subset sums filed under how many numbers went into them, and a size-two pick of 12 on the left can only be completed by a size-zero pick on the right.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'every subset of each half',
          // Left half [3, 9]: the four subset sums.
          values: [0, 3, 9, 12],
          labels: ['{} · 0', '{3} · 1', '{9} · 1', '{3,9} · 2'],
          // Right half [7, 3]: the four subset sums.
          secondary: [0, 7, 3, 10],
          secondaryLabels: ['{} · 0', '{7} · 1', '{3} · 1', '{7,3} · 2'],
          marks: [3],
          secondaryMarks: [0],
          cursors: [
            { at: 3, label: 'size 2', tone: 'read', step: 0 },
            { at: 0, label: 'needs size 0', tone: 'pivot', lane: 'bottom', step: 0 },
          ],
          band: { from: 0, to: 3 },
          note: 'total 22',
        }),
        motifIds: [...MIN_DIFF_MOTIFS, 'divide-halves', 'sorted-rails'],
      },
      {
        id: 'mindiff-two-pans',
        title: 'Twelve Against Ten',
        trigger: 'Gap is |total − 2 × one side|',
        story:
          'With a total of 22, the pair {3, 9} weighing 12 against {7, 3} weighing 10 leaves a gap of 2, and since no two-against-two split of these four numbers reaches 11 on each pan, 2 is the smallest gap available.',
        art: drawn({
          archetype: 'scale',
          caption: 'twelve against ten',
          values: [12, 10],
          labels: ['{3, 9} = 12', '{7, 3} = 10'],
          band: { label: 'gap 2, and 11 apiece is unreachable' },
          note: '|22 − 2 × 12| = 2',
        }),
        motifIds: [...MIN_DIFF_MOTIFS, 'midpoint-probe'],
      },
      {
        id: 'mindiff-equal-sizes',
        title: 'Three Against One',
        trigger: 'Closest to half is not enough',
        story:
          'On [1, 1, 1, 5] the subset nearest half the total is {1, 1, 1} at 3 against {5}, a gap of 2, but three against one is not a split of four numbers into halves, and the legal best is {1, 5} against {1, 1}, a gap of 4.',
        art: drawn({
          archetype: 'rail',
          caption: 'sizes must match',
          values: [1, 1, 1, 5],
          labels: ['1', '1', '1', '5'],
          marks: [0, 1, 2],
          hollowMarks: [3],
          cursors: [{ at: 2, label: 'three taken', tone: 'read', step: 0 }],
          band: { from: 0, to: 2, label: 'three against one is not a legal split' },
          note: 'answers 2, truth is 4',
        }),
        motifIds: [...MIN_DIFF_MOTIFS, 'length-gate'],
      },
    ],
  },
  {
    problem: requireDpRefStateProblem('imp-69-longest-valid-parentheses'),
    eyebrow: 'A boundary under the pile',
    method: 'Index stack · measure from the new top',
    accent: 'amber',
    requiredMotifIds: VALID_PARENS_MOTIFS,
    samples: [
      {
        id: 'lvp-anchor-at-the-bottom',
        title: 'Anchor First',
        trigger: 'Seed −1 before the scan starts',
        story:
          'Scanning )()()) the pile starts holding −1, the leading ) replaces it with index 0, and from then on the pile rises to two and falls back onto that boundary index until the final ) pops it away and becomes the boundary itself.',
        art: drawn({
          archetype: 'stack',
          caption: 'the boundary at the bottom',
          // Pile height after each character of ")()())".
          values: [1, 2, 1, 2, 1, 1],
          // What the pile actually holds at i = 4, bottom first.
          secondary: [0, 3],
          secondaryLabels: ['stack at i = 4'],
          marks: [2, 4],
          cursors: [{ at: 4, label: 'pop, then measure', tone: 'read' }],
          note: 'index 0 is no opener',
        }),
        motifIds: [...VALID_PARENS_MOTIFS, 'pending-openers', 'empty-stack-guard'],
      },
      {
        id: 'lvp-measure-to-the-top',
        title: 'Measure To Top',
        trigger: 'Pop first, then measure to the top',
        story:
          'At index 4 the closing bracket pops index 3 off the pile, the new top is the boundary 0, and the span is read as 4 − 0 = 4, which is exactly the run ()() lying between that boundary and the read head.',
        art: drawn({
          archetype: 'sweep',
          caption: 'measure to the new top',
          values: [0, 1, 2, 3, 4, 5],
          labels: [')', '(', ')', '(', ')', ')'],
          marks: [1, 2, 3, 4],
          hollowMarks: [0, 5],
          cursors: [
            { at: 0, label: 'boundary', tone: 'pivot', step: 0 },
            { at: 4, label: 'i = 4', tone: 'read', step: 1 },
          ],
          band: { from: 1, to: 4, label: 'i − top = 4' },
          note: 'best = 4',
        }),
        motifIds: [...VALID_PARENS_MOTIFS, 'pop-closes'],
      },
      {
        id: 'lvp-no-anchor',
        title: 'Nothing Underneath',
        trigger: 'Empty pile? Something must anchor it',
        story:
          'Starting from an empty pile, the first ) of ()() pops onto nothing and index 1 is pushed as the boundary, so the second pair measures only 3 − 1 = 2 and the answer comes back 2 where the whole string is valid at 4.',
        art: drawn({
          archetype: 'rail',
          caption: 'no anchor under the pile',
          values: [0, 1, 2, 3],
          labels: ['(', ')', '(', ')'],
          marks: [2, 3],
          hollowMarks: [0, 1],
          cursors: [
            { at: 1, label: 'becomes the boundary', tone: 'pivot', step: 0 },
            { at: 3, label: 'i = 3', tone: 'read', step: 0 },
          ],
          band: { from: 2, to: 3, label: '3 − 1 = 2, and the first pair is lost' },
          note: 'answers 2, not 4',
        }),
        motifIds: [...VALID_PARENS_MOTIFS, 'empty-stack-guard'],
      },
    ],
  },
  {
    problem: requireDpRefStateProblem('imp-70-maximal-rectangle'),
    eyebrow: 'Rows become bars',
    method: 'Row histograms · one monotonic stack each',
    accent: 'ice',
    requiredMotifIds: MAX_RECT_MOTIFS,
    samples: [
      {
        id: 'maxrect-row-of-bars',
        title: 'Heights Roll Down',
        trigger: 'Each row is bars over the rows above',
        story:
          'Rolling down the example matrix, column 0 counts 1, 2, 3, 4 consecutive ones while column 1 is knocked back to zero in three of its four rows, so row 2 hands the histogram 3, 1, 3, 2, 2 to the stack and every rectangle ending on that row is a span of bars inside it.',
        art: drawn({
          archetype: 'grid',
          caption: 'each row is a histogram',
          // height[r][c]: consecutive ones ending at that cell.
          values: [1, 0, 1, 0, 0, 2, 0, 2, 1, 1, 3, 1, 3, 2, 2, 4, 0, 0, 3, 0],
          labels: [
            '1',
            '0',
            '1',
            '0',
            '0',
            '2',
            '0',
            '2',
            '1',
            '1',
            '3',
            '1',
            '3',
            '2',
            '2',
            '4',
            '0',
            '0',
            '3',
            '0',
          ],
          columns: 5,
          marks: [10, 11, 12, 13, 14],
          // The two cells stacked above the focus, which is why it reads 3.
          secondaryMarks: [2, 7],
          focus: 12,
          band: { label: 'a single 0 resets that column to nothing' },
          note: 'row 2 → 3, 1, 3, 2, 2',
        }),
        motifIds: [...MAX_RECT_MOTIFS, 'rolling-cells'],
      },
      {
        id: 'maxrect-widest-cheap-span',
        title: 'Held By The Short Wall',
        trigger: 'Width times the shortest bar inside',
        story:
          'In the histogram 3, 1, 3, 2, 2 the lone 1 at column 1 cuts every wide span, and the winner is columns 2 to 4 pressed down to height 2 by the shortest bar standing inside that span: three wide, two tall, area 6.',
        art: drawn({
          archetype: 'skyline',
          caption: 'the winning rectangle',
          values: [3, 1, 3, 2, 2],
          labels: ['3', '1', '3', '2', '2'],
          marks: [2, 3, 4],
          bandFit: 'rectangle',
          cursors: [{ at: 1, label: 'the 1 cuts here', tone: 'pivot', step: 0 }],
          band: { from: 2, to: 4, label: '3 wide × 2 tall = 6' },
          note: 'area 6',
        }),
        motifIds: [...MAX_RECT_MOTIFS, 'pop-closes', 'live-rectangle'],
      },
      {
        id: 'maxrect-never-drained',
        title: 'Left Standing',
        trigger: 'Drain the stack at the row end',
        story:
          'Ending the row without a sentinel bar leaves columns 1, 3 and 4 standing on the stack un-popped, so the three-wide block on the right is never measured and the best area over the whole matrix comes back 4 instead of 6.',
        art: drawn({
          archetype: 'stack',
          caption: 'nothing drains the stack',
          values: [3, 1, 3, 2, 2],
          // Column indices still on the stack when the row ends.
          secondary: [1, 3, 4],
          secondaryLabels: ['stack at row end'],
          marks: [1, 3, 4],
          cursors: [{ at: 4, label: 'never undercut', tone: 'read' }],
          note: 'answers 4, not 6',
        }),
        motifIds: [...MAX_RECT_MOTIFS, 'table-maximum'],
      },
    ],
  },
  {
    problem: requireDpRefStateProblem('imp-81-range-sum-query-2d-immutable'),
    eyebrow: 'Four reads, any rectangle',
    method: 'Padded prefix table · four corner reads',
    accent: 'amber',
    requiredMotifIds: RANGE_2D_MOTIFS,
    samples: [
      {
        id: 'rsq2d-corner-recurrence',
        title: 'Build The Corner',
        trigger: 'Add above and left, drop the overlap',
        story:
          'The prefix table gets a zero row and a zero column before anything else, and the cell holding 14 is written as matrix[1][1] = 6 plus the 3 above it plus the 8 to its left minus the 3 that both of those already counted.',
        art: drawn({
          archetype: 'grid',
          caption: 'padded, then cumulative',
          values: [0, 0, 0, 0, 0, 0, 3, 3, 4, 8, 0, 8, 14, 18, 24, 0, 9, 17, 21, 28],
          labels: [
            '0',
            '0',
            '0',
            '0',
            '0',
            '0',
            '3',
            '3',
            '4',
            '8',
            '0',
            '8',
            '14',
            '18',
            '24',
            '0',
            '9',
            '17',
            '21',
            '28',
          ],
          columns: 5,
          marks: [0, 1, 2, 3, 4, 5, 10, 15],
          // Above, left, and the corner both of them contain.
          secondaryMarks: [6, 7, 11],
          focus: 12,
          band: { label: '6 + 3 + 8 − 3 = 14' },
          note: 'row 0 and column 0 stay zero',
        }),
        motifIds: [...RANGE_2D_MOTIFS, 'seed-cells', 'prefix-pair'],
      },
      {
        id: 'rsq2d-four-corners',
        title: 'Four Corners',
        trigger: 'Big corner, two strips, corner back',
        story:
          'The query rows 1–2 by columns 1–2 reads exactly four cells of the table — 21 at the far corner, 4 above it, 9 to its left and 3 back at the shared corner — and 21 − 4 − 9 + 3 answers 11 without touching the matrix again.',
        art: drawn({
          archetype: 'loom',
          caption: 'four corners, one answer',
          values: [0, 0, 0, 0, 0, 0, 3, 3, 4, 8, 0, 8, 14, 18, 24, 0, 9, 17, 21, 28],
          labels: [
            'c0',
            'c1',
            'c2',
            'c3',
            'c4',
            '',
            '',
            '',
            '',
            '',
            '',
            '',
            '',
            '',
            '',
            '',
            '',
            '',
            '',
            '',
          ],
          secondaryLabels: ['r0', 'r1', 'r2', 'r3'],
          columns: 5,
          marks: [6, 8, 16, 18],
          secondaryMarks: [6, 8, 16],
          focus: 18,
          band: { label: '21 − 4 − 9 + 3 = 11' },
          note: 'rows 1–2, columns 1–2',
        }),
        motifIds: [...RANGE_2D_MOTIFS, 'range-by-difference'],
      },
      {
        id: 'rsq2d-overlap-twice',
        title: 'Overlap Twice',
        trigger: 'Subtract twice, add back once',
        story:
          'Dropping the last term and returning 21 − 4 − 9 removes the block above and left of the rectangle twice, once inside each strip, so the same query answers 8 instead of 11 and the error is exactly the 3 sitting in that corner.',
        art: drawn({
          archetype: 'rail',
          caption: 'three terms answer eight',
          values: [21, 4, 9, 3],
          labels: ['+21', '−4', '−9', '+3'],
          marks: [0, 1, 2],
          hollowMarks: [3],
          cursors: [{ at: 3, label: 'dropped', tone: 'pivot', step: 0 }],
          band: { from: 1, to: 2, label: 'the shared corner leaves twice' },
          note: '21 − 4 − 9 = 8',
        }),
        motifIds: [...RANGE_2D_MOTIFS, 'range-by-difference'],
      },
    ],
  },
] as const satisfies readonly SceneBookEntry[];
