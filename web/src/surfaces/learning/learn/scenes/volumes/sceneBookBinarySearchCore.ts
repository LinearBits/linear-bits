import { requireBinarySearchCoreProblem } from '../problems/sceneBinarySearchCoreProblems';
import type { SceneMotifId } from '../sceneMotifs';
import { drawn, type SceneBookEntry } from '../sceneBookTypes';

/**
 * The shrinking corridor: one lantern at the middle, one comparison, and a
 * doorway sealed on the half that provably cannot hold the answer. The plain
 * search returns the moment the lantern lands on the target; every boundary
 * variant refuses to stop there and keeps squeezing until the window is empty,
 * because the thing being searched for is not a value but the index where a
 * yes/no test flips.
 */

const BINARY_SEARCH_MOTIFS = [
  'halving-window',
  'midpoint-probe',
  'kept-half',
  'straddling-bounds',
] as const satisfies readonly SceneMotifId[];

const RECURSIVE_MOTIFS = [
  'halving-window',
  'midpoint-probe',
  'kept-half',
  'call-stack-frames',
] as const satisfies readonly SceneMotifId[];

const FIRST_LAST_MOTIFS = [
  'first-true-boundary',
  'halving-window',
  'kept-half',
  'straddling-bounds',
] as const satisfies readonly SceneMotifId[];

const SMALLEST_LETTER_MOTIFS = [
  'first-true-boundary',
  'midpoint-probe',
  'kept-half',
  'running-best',
] as const satisfies readonly SceneMotifId[];

const RIGHT_INTERVAL_MOTIFS = [
  'first-true-boundary',
  'sorted-rails',
  'original-index-frame',
  'kept-half',
] as const satisfies readonly SceneMotifId[];

const MISSING_AP_MOTIFS = [
  'first-true-boundary',
  'midpoint-probe',
  'halving-window',
  'straddling-bounds',
] as const satisfies readonly SceneMotifId[];

const MISSING_NUMBER_MOTIFS = [
  'expected-total',
  'closed-form',
  'one-pass-only',
] as const satisfies readonly SceneMotifId[];

/** Halving: seal a half, then keep squeezing until the window itself is the answer. */
export const BINARY_SEARCH_CORE_SCENE_ENTRIES = [
  {
    problem: requireBinarySearchCoreProblem('binary-search'),
    eyebrow: 'Half the world each step',
    method: 'Closed window · compare mid, seal a half',
    accent: 'amber',
    requiredMotifIds: BINARY_SEARCH_MOTIFS,
    samples: [
      {
        id: 'bsearch-lantern-at-the-middle',
        title: 'Lantern At Mid',
        trigger: 'Read a[mid] · seal the dead half',
        story:
          'Searching 9 in [1, 3, 4, 6, 8, 9, 11, 14, 17], the lantern at index 4 reads 8, which is under the target, so the four cells holding 1, 3, 4 and 6 are sealed unread and lo jumps to index 5.',
        art: drawn({
          archetype: 'rail',
          caption: 'read the middle first',
          values: [1, 3, 4, 6, 8, 9, 11, 14, 17],
          labels: ['1', '3', '4', '6', '8', '9', '11', '14', '17'],
          // The probed cell; everything left of it dies on this one comparison.
          marks: [4],
          cursors: [
            { at: 0, label: 'lo = 0', tone: 'left' },
            { at: 4, label: 'a[4] = 8', tone: 'pivot' },
            { at: 8, label: 'hi = 8', tone: 'right' },
          ],
          band: { from: 0, to: 8, label: '9 is somewhere in here' },
          note: 'mid = lo + (hi − lo) / 2',
        }),
        motifIds: [...BINARY_SEARCH_MOTIFS, 'overflow-safe-mid', 'discard-one-side'],
      },
      {
        id: 'bsearch-frame-closes-on-nine',
        title: 'Frame Of One',
        trigger: 'Window down to one? One last probe decides',
        story:
          'With lo at 5 and hi at 8 the frame squeezes inward, the probe at index 6 reads 11 and drops hi to 5, and the single surviving cell holds 9, so the search returns index 5 rather than the value itself.',
        art: drawn({
          archetype: 'window',
          caption: 'the frame squeezes onto 9',
          values: [1, 3, 4, 6, 8, 9, 11, 14, 17],
          labels: ['1', '3', '4', '6', '8', '9', '11', '14', '17'],
          marks: [5],
          motion: 'inward',
          cursors: [{ at: 6, label: '11 > 9', tone: 'pivot', step: -1 }],
          band: { from: 5, to: 8, label: 'lo = 5, hi = 8' },
          note: 'answer: index 5',
        }),
        motifIds: [...BINARY_SEARCH_MOTIFS, 'inward-squeeze', 'pointer-penguins'],
      },
      {
        id: 'bsearch-lo-that-never-moves',
        title: 'Lo That Sticks',
        trigger: 'Not shrinking? mid + 1 is missing',
        story:
          'Searching 3 in the two-cell window [1, 3], the top lane writes lo = mid after reading 1 at index 0, so lo sits at 0 for every later pass, while the bottom lane writes lo = mid + 1 and lands on 3 immediately.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'lo = mid never moves',
          // Top lane: the buggy update. Bottom lane: the same two cells, fixed.
          values: [1, 3],
          labels: ['1', '3'],
          secondary: [1, 3],
          secondaryLabels: ['1', '3'],
          // The gate line joins the stuck probe above to the cell it should reach below.
          marks: [0],
          secondaryMarks: [1],
          cursors: [
            { at: 0, label: 'lo = mid = 0', tone: 'left', step: 0 },
            { at: 1, label: 'lo = mid + 1', tone: 'write', lane: 'bottom', step: 1 },
          ],
          band: { from: 0, to: 1 },
          note: 'top lane spins forever',
        }),
        motifIds: [...BINARY_SEARCH_MOTIFS, 'pointer-penguins', 'inward-squeeze'],
      },
    ],
  },
  {
    problem: requireBinarySearchCoreProblem('binary-search-recursive'),
    eyebrow: 'Nine values, four frames',
    method: 'One frame per half · return it unchanged',
    accent: 'ice',
    requiredMotifIds: RECURSIVE_MOTIFS,
    samples: [
      {
        id: 'bsearch-rec-one-half-gets-a-frame',
        title: 'One Half Only',
        trigger: 'Recurse into one half, never both',
        story:
          'The first frame owns [0, 8], reads 8 at index 4 and hands the entire job to search(5, 8), so index 4 and the cells holding 1, 3, 4 and 6 never get a child frame — none is ever created to open them.',
        art: drawn({
          archetype: 'tree',
          caption: 'one call, two halves',
          values: [1, 3, 4, 6, 8, 9, 11, 14, 17],
          labels: ['1', '3', '4', '6', '8', '9', '11', '14', '17'],
          marks: [5],
          secondaryLabels: ['a[0..4] no child frame', 'a[5..8] one child frame'],
          band: { label: 'search(0, 8) · mid = 4' },
          note: 'target 9',
        }),
        motifIds: [...RECURSIVE_MOTIFS, 'discard-one-side'],
      },
      {
        id: 'bsearch-rec-pile-of-frames',
        title: 'Pile Of Frames',
        trigger: 'Count frames, not cells · that is space',
        story:
          'Three frames pile up for target 9 — a window of nine probing mid 4, a window of four probing mid 6, a window of one probing mid 5 — and only the top plate finds it, so the pile’s height is the whole space bill.',
        art: drawn({
          archetype: 'stack',
          caption: 'windows 9, 4, then 1',
          // Bar heights are the window lengths each live frame still owns.
          values: [9, 4, 1],
          // The plates carry the midpoint each frame probes; the top one is the hit.
          secondary: [4, 6, 5],
          secondaryLabels: ['call stack'],
          marks: [2],
          cursors: [{ at: 2, label: 'window of 1', tone: 'write' }],
          note: 'depth 3, answer 5',
        }),
        motifIds: [...RECURSIVE_MOTIFS, 'pointer-penguins'],
      },
      {
        id: 'bsearch-rec-answer-dropped-going-up',
        title: 'Dropped Answer',
        trigger: 'Recursive call needs return in front',
        story:
          'The deepest frame reads 9 at index 5 and returns it, but its parent search(5, 8) made that call without a return in front, so it drops the 5 on the way up and falls through to −1, and an array holding 9 reports it absent.',
        art: drawn({
          archetype: 'chain',
          caption: 'the 5 never arrives',
          // One node per live frame, labelled by the window it owns.
          values: [0, 1, 2],
          labels: ['0–8', '5–8', '5–5'],
          marks: [2],
          // Both links are travelled backwards: this is the return journey.
          secondaryMarks: [0, 1],
          focus: 0,
          cursors: [{ at: 2, label: 'found index 5', tone: 'write' }],
          band: { label: 'a call without return answers −1' },
          note: 'first caller says −1',
        }),
        motifIds: [...RECURSIVE_MOTIFS, 'straddling-bounds'],
      },
    ],
  },
  {
    problem: requireBinarySearchCoreProblem(
      'imp-53-find-first-and-last-position-of-element-in-sorte',
    ),
    eyebrow: 'Two searches, one block',
    method: 'Two bound searches · first >= then first >',
    accent: 'amber',
    requiredMotifIds: FIRST_LAST_MOTIFS,
    samples: [
      {
        id: 'first-last-first-not-smaller',
        title: 'First Not Smaller',
        trigger: 'a[mid] >= 8? Keep mid, squeeze left',
        story:
          'Hunting the first 8 in [5, 7, 7, 8, 8, 10], the probe at index 2 reads 7 and pushes lo past it, while a probe reading 8 keeps its own index alive by pulling hi down to it, so the window closes on index 3.',
        art: drawn({
          archetype: 'rail',
          caption: 'first index not below 8',
          values: [5, 7, 7, 8, 8, 10],
          labels: ['5', '7', '7', '8', '8', '10'],
          marks: [3],
          cursors: [
            { at: 2, label: '7 < 8', tone: 'left', step: 1 },
            { at: 3, label: 'lower = 3', tone: 'write' },
          ],
          band: { from: 3, to: 5, label: 'still not below 8' },
          note: 'equality never returns early',
        }),
        motifIds: [...FIRST_LAST_MOTIFS, 'sorted-rails'],
      },
      {
        id: 'first-last-gap-is-the-block',
        title: 'Gap Is The Block',
        trigger: 'last = upper − 1, never upper',
        story:
          'The first-not-smaller search stops at index 3 and the first-strictly-greater search stops at index 5, so the two chalk lines fence exactly two cells, the count is 5 − 3, and the reported pair is [3, 4] rather than [3, 5].',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'two bounds, one block',
          // Top lane: the >= search. Bottom lane: the > search over the same cells.
          values: [5, 7, 7, 8, 8, 10],
          labels: ['5', '7', '7', '8', '8', '10'],
          secondary: [5, 7, 7, 8, 8, 10],
          secondaryLabels: ['5', '7', '7', '8', '8', '10'],
          marks: [3],
          secondaryMarks: [5],
          cursors: [
            { at: 3, label: 'first >= 8', tone: 'read' },
            { at: 5, label: 'first > 8', tone: 'read', lane: 'bottom' },
          ],
          band: { from: 3, to: 4 },
          note: 'answer [3, 4]',
        }),
        motifIds: [...FIRST_LAST_MOTIFS, 'sorted-rails', 'pointer-penguins'],
      },
      {
        id: 'first-last-bound-without-a-value',
        title: 'Bound, No Value',
        trigger: 'Bound on a non-target? It was never there',
        story:
          'Searching for 6 the same bound scan settles on index 1, where a[1] holds 7, not 6, so the target is absent and the answer is [−1, −1] at once — not the [1, 0] that [lower, upper − 1] would print unchecked, since the first-greater bound is 1 as well.',
        art: drawn({
          archetype: 'window',
          caption: 'a bound with no value',
          values: [5, 7, 7, 8, 8, 10],
          labels: ['5', '7', '7', '8', '8', '10'],
          marks: [1],
          motion: 'inward',
          cursors: [{ at: 1, label: 'a[1] = 7 ≠ 6', tone: 'pivot' }],
          band: { from: 1, to: 1, label: 'the lower bound stops at 1' },
          note: 'answer [−1, −1]',
        }),
        motifIds: [...FIRST_LAST_MOTIFS, 'inward-squeeze'],
      },
    ],
  },
  {
    problem: requireBinarySearchCoreProblem('imp-48-find-smallest-letter-greater-than-target'),
    eyebrow: 'Strictly greater, then left',
    method: 'Bound search · record mid, squeeze left',
    accent: 'ice',
    requiredMotifIds: SMALLEST_LETTER_MOTIFS,
    samples: [
      {
        id: 'smallest-letter-record-then-left',
        title: 'Record Then Left',
        trigger: 'Greater? Record it and keep going left',
        story:
          'With target a the probe at index 1 reads f, which is strictly greater, so f is written down as the running answer and the hunt still walks left, where c beats it and becomes the record the emptied window finally returns.',
        art: drawn({
          archetype: 'rail',
          caption: 'greater? write it down',
          values: [0, 1, 2],
          labels: ['c', 'f', 'j'],
          marks: [0],
          cursors: [
            { at: 1, label: 'f > a', tone: 'pivot', step: -1 },
            { at: 0, label: 'record 0', tone: 'write' },
          ],
          band: { from: 0, to: 0, label: 'a smaller winner may hide here' },
          note: 'answer c',
        }),
        motifIds: [...SMALLEST_LETTER_MOTIFS, 'sorted-rails'],
      },
      {
        id: 'smallest-letter-wraps-past-j',
        title: 'Wrap Past J',
        trigger: 'No record written? Answer is letters[0]',
        story:
          'Target j leaves no letter strictly greater, so the window empties with the record never written, and the seam of the ring carries the answer round from j back to c instead of reporting that the list holds nothing.',
        art: drawn({
          archetype: 'ring',
          caption: 'nothing greater, wrap home',
          values: [0, 1, 2],
          labels: ['c', 'f', 'j'],
          marks: [0],
          cursors: [{ at: 2, label: 'target j', tone: 'pivot' }],
          // A ring band is allowed to run backwards: this one crosses the seam.
          band: { from: 2, to: 0, label: 'no record · wrap' },
          note: 'answer c',
        }),
        motifIds: [...SMALLEST_LETTER_MOTIFS, 'rotation-seam', 'wrap-seam'],
      },
      {
        id: 'smallest-letter-equal-is-too-small',
        title: 'Equal Is Small',
        trigger: 'Equal counts as too small · use >',
        story:
          'For target c the strict test steps over the c at index 0 and answers f, while the same search written with >= records index 0 on its last probe and hands back the target itself, a letter that is not greater than c.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'equal is not greater',
          // Top lane: letters[mid] > c. Bottom lane: the same probe run with >=.
          values: [0, 1, 2],
          labels: ['c', 'f', 'j'],
          secondary: [0, 1, 2],
          secondaryLabels: ['c', 'f', 'j'],
          marks: [1],
          secondaryMarks: [0],
          cursors: [
            { at: 1, label: '> answers f', tone: 'write' },
            { at: 0, label: '>= answers c', tone: 'read', lane: 'bottom' },
          ],
          band: { from: 0, to: 1 },
          note: 'target c',
        }),
        motifIds: [...SMALLEST_LETTER_MOTIFS, 'pointer-penguins'],
      },
    ],
  },
  {
    problem: requireBinarySearchCoreProblem('imp-50-find-right-interval'),
    eyebrow: 'Ends hunting for starts',
    method: 'Sorted starts · first start at or after end',
    accent: 'amber',
    requiredMotifIds: RIGHT_INTERVAL_MOTIFS,
    samples: [
      {
        id: 'right-interval-end-meets-start',
        title: 'End Meets Start',
        trigger: 'First start at or after this end',
        story:
          'Interval [1, 2] ends at 2; among the sorted starts 1, 2 and 3 the last one below 2 is 1, so the next start, 2, is the first one not smaller — it belongs to [2, 3], and [1, 2] answers with that interval’s original index 1.',
        art: drawn({
          archetype: 'interval',
          caption: 'end 2 meets start 2',
          // Each span drawn at its own end value; the search runs right along the row.
          values: [4, 3, 2],
          labels: ['[3,4]', '[2,3]', '[1,2]'],
          marks: [1],
          cursors: [
            { at: 2, label: 'end 2', tone: 'read' },
            { at: 1, label: 'start 2', tone: 'write' },
          ],
          band: { from: 0, to: 2, label: 'ends hunt starts' },
          note: 'answer 1',
        }),
        motifIds: [...RIGHT_INTERVAL_MOTIFS, 'sort-by-end'],
      },
      {
        id: 'right-interval-carry-the-ticket',
        title: 'Carry The Ticket',
        trigger: 'Sorted slot is not the answer index',
        story:
          'The starts 3, 2 and 1 sort into 1, 2, 3 with their tickets #2, #1 and #0 riding underneath, so when [2, 3] ends at 3 the last start below it sits in slot 1, the right interval sits in slot 2, and the answer read off that ticket is 0.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'sorted slot, original ticket',
          // Top lane: starts in sorted order. Bottom lane: the index each one came from.
          values: [1, 2, 3],
          labels: ['1', '2', '3'],
          secondary: [2, 1, 0],
          secondaryLabels: ['#2', '#1', '#0'],
          marks: [2],
          secondaryMarks: [2],
          cursors: [
            { at: 2, label: 'first start ≥ 3', tone: 'read' },
            { at: 2, label: 'answer 0', tone: 'write', lane: 'bottom' },
          ],
          band: { from: 1, to: 2 },
          note: 'not slot 2',
        }),
        motifIds: [...RIGHT_INTERVAL_MOTIFS, 'index-not-value', 'sort-then-scan'],
      },
      {
        id: 'right-interval-nothing-reaches-four',
        title: 'Nothing Reaches 4',
        trigger: 'lo off the end? Answer is −1',
        story:
          'Interval [3, 4] ends at 4, and since the largest sorted start is 3 every probe reads too small, so the record climbs to the last slot while lo runs past it — no slot follows the record, and this interval answers −1.',
        art: drawn({
          archetype: 'rail',
          caption: 'no start reaches 4',
          values: [1, 2, 3],
          labels: ['1', '2', '3'],
          cursors: [{ at: 2, label: 'lo runs past 3', tone: 'left', step: 1 }],
          band: { from: 0, to: 2, label: 'every start is under 4' },
          note: 'answer −1',
        }),
        motifIds: [...RIGHT_INTERVAL_MOTIFS, 'halving-window'],
      },
    ],
  },
  {
    problem: requireBinarySearchCoreProblem('imp-51-missing-number-in-arithmetic-progression'),
    eyebrow: 'The ladder slips once',
    method: 'Expected ladder · first index that lies',
    accent: 'ice',
    requiredMotifIds: MISSING_AP_MOTIFS,
    samples: [
      {
        id: 'missing-ap-expected-over-actual',
        title: 'Ladder Over Row',
        trigger: 'Compare a[mid] with a[0] + mid·d',
        story:
          'The ladder 5, 7, 9, 11 built from a[0] = 5 and d = 2 lies over the actual 5, 7, 11, 13, and the first slot where the two disagree is index 2, where 9 was expected and 11 is standing.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'the ladder slips at 2',
          // Top lane: a[0] + i·d. Bottom lane: what the array really holds.
          values: [5, 7, 9, 11],
          labels: ['5', '7', '9', '11'],
          secondary: [5, 7, 11, 13],
          secondaryLabels: ['5', '7', '11', '13'],
          marks: [2],
          secondaryMarks: [2],
          cursors: [
            { at: 2, label: 'expected 9', tone: 'read' },
            { at: 2, label: 'found 11', tone: 'pivot', lane: 'bottom' },
          ],
          band: { from: 2, to: 3 },
          note: 'd = (13 − 5) / 4 = 2',
        }),
        motifIds: [...MISSING_AP_MOTIFS, 'sorted-rails'],
      },
      {
        id: 'missing-ap-probe-picks-a-side',
        title: 'Probe Picks Side',
        trigger: 'Match? Gap is right. Lie? Gap is left',
        story:
          'Probing index 1 finds 7 exactly where 5 + 1·2 predicts, so the gap lies further right and lo jumps to 2, where 11 occupies the slot the ladder reserved for 9 and the window closes on the answer.',
        art: drawn({
          archetype: 'rail',
          caption: 'match right, mismatch left',
          values: [5, 7, 11, 13],
          labels: ['5', '7', '11', '13'],
          marks: [2],
          cursors: [
            { at: 1, label: '7 = 5 + 1·2', tone: 'left', step: 1 },
            { at: 2, label: '11 ≠ 9', tone: 'pivot' },
          ],
          band: { from: 2, to: 2, label: 'window closes on index 2' },
          note: 'missing 9',
        }),
        motifIds: [...MISSING_AP_MOTIFS, 'kept-half'],
      },
      {
        id: 'missing-ap-rungs-from-a-guess',
        title: 'Rungs From Guess',
        trigger: 'Take d from the ends, not the first pair',
        story:
          'Taking d from the first pair of [15, 13, 12] gives −2 and builds the rungs 15, 13, 11, 9, so the search meets 12 where it expected 11 and answers 11, while d from the ends gives −1 and answers 14.',
        art: drawn({
          archetype: 'ladder',
          caption: 'rungs built on a guess',
          // The ladder a[1] − a[0] predicts; the last two rungs exist nowhere.
          values: [15, 13, 11, 9],
          labels: ['15', '13', '11', '9'],
          marks: [2, 3],
          // Rung 2 is judged against the two rungs already agreed on below it.
          secondaryMarks: [0, 1],
          focus: 2,
          cursors: [{ at: 2, label: '12 stands here', tone: 'pivot' }],
          band: { label: 'd = −2 from the first pair' },
          note: 'answers 11, not 14',
        }),
        motifIds: [...MISSING_AP_MOTIFS, 'sorted-rails'],
      },
    ],
  },
  {
    problem: requireBinarySearchCoreProblem('imp-52-missing-number'),
    eyebrow: 'A seat with no ticket',
    method: 'Whole 0…n total · subtract every value',
    accent: 'amber',
    requiredMotifIds: MISSING_NUMBER_MOTIFS,
    samples: [
      {
        id: 'missing-number-sorted-then-probed',
        title: 'Sort Then Probe',
        trigger: 'a[mid] = mid? Gap is to the right',
        story:
          'Sorting [3, 0, 1] into 0, 1, 3 puts every number below the gap on its own index, and the probe at index 2 finds 3 where 2 belongs, so the boundary is index 2 and the missing number is 2.',
        art: drawn({
          archetype: 'rail',
          caption: 'sort 3, 0, 1 first',
          values: [0, 1, 3],
          labels: ['0', '1', '3'],
          marks: [2],
          cursors: [
            { at: 1, label: 'a[1] = 1', tone: 'left', step: 1 },
            { at: 2, label: 'a[2] = 3', tone: 'pivot' },
          ],
          band: { from: 2, to: 2, label: 'boundary index 2' },
          note: 'answer 2',
        }),
        motifIds: [...MISSING_NUMBER_MOTIFS, 'sort-then-scan'],
      },
      {
        id: 'missing-number-empty-cubby',
        title: 'Empty Cubby',
        trigger: 'Which numbered slot has no card?',
        story:
          'Filing 3, 0 and 1 into the numbered cubbies 0 through 3 leaves slot 2 empty — exactly the 2 left over when the cards’ sum 3 + 0 + 1 = 4 is taken from the full 0 + 1 + 2 + 3 = 6.',
        art: drawn({
          archetype: 'cubbies',
          caption: 'one cubby, no card',
          // Cubby i holds the number i, or nothing when i is the missing one.
          values: [0, 1, 2, 3],
          labels: ['0', '1', '', '3'],
          marks: [0, 1, 3],
          focus: 2,
          secondary: [2],
          secondaryLabels: ['missing'],
          cursors: [{ at: 2, label: 'no card', tone: 'read' }],
          band: { label: '6 − (3 + 0 + 1) = 2' },
          note: 'n = 3',
        }),
        motifIds: [...MISSING_NUMBER_MOTIFS, 'pointer-penguins'],
      },
      {
        id: 'missing-number-runs-off-the-end',
        title: 'Off The End',
        trigger: 'No mismatch anywhere? Answer is n',
        story:
          'For [0, 1] every index holds its own number and no probe ever mismatches, so lo walks to the phantom slot 2: a search capped at hi = n − 1 answers −1, while one capped at hi = n answers 2.',
        art: drawn({
          archetype: 'window',
          caption: 'the slot past the last cell',
          // Slot 2 is not in the array at all; hi is allowed to name it anyway.
          values: [0, 1, 2],
          labels: ['0', '1', '—'],
          marks: [2],
          motion: 'inward',
          cursors: [{ at: 2, label: 'lo stops here', tone: 'write' }],
          band: { from: 0, to: 2, label: 'hi = n, not n − 1' },
          note: 'answer 2',
        }),
        motifIds: [...MISSING_NUMBER_MOTIFS, 'straddling-bounds'],
      },
    ],
  },
] as const satisfies readonly SceneBookEntry[];
