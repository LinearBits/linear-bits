import { requireStackQueueProblem } from '../problems/sceneStackQueueProblems';
import type { SceneMotifId } from '../sceneMotifs';
import { drawn, type SceneBookEntry } from '../sceneBookTypes';

const PREFIX_TO_POSTFIX_MOTIFS = [
  'reverse-scan',
  'top-only-reach',
  'pop-order',
] as const satisfies readonly SceneMotifId[];

const OCEAN_VIEW_MOTIFS = [
  'reverse-scan',
  'monotonic-stack',
  'trusted-max',
] as const satisfies readonly SceneMotifId[];

const SLIDING_WINDOW_MAX_MOTIFS = [
  'fixed-window',
  'index-not-value',
  'amortized-once',
] as const satisfies readonly SceneMotifId[];

const RAIN_YARD_MOTIFS = [
  'trusted-max',
  'limiting-wall',
  'basin-fill',
  'inward-squeeze',
] as const satisfies readonly SceneMotifId[];

const QUEUE_WITH_MAX_MOTIFS = [
  'queue-lane',
  'shadow-structure',
  'dominated-drop',
] as const satisfies readonly SceneMotifId[];

const STACK_WITH_MIN_MOTIFS = [
  'carried-minimum',
  'top-only-reach',
  'empty-stack-guard',
] as const satisfies readonly SceneMotifId[];

export const STACK_QUEUE_SCENE_ENTRIES_PART_2 = [
  {
    problem: requireStackQueueProblem('prep-stacks-queues-prefix-to-postfix'),
    eyebrow: 'Same stack, backwards',
    method: 'Right-to-left scan · pop left first',
    accent: 'ice',
    requiredMotifIds: PREFIX_TO_POSTFIX_MOTIFS,
    samples: [
      {
        id: 'prefix-to-postfix-read-it-backwards',
        title: 'Read It Backwards',
        trigger: 'Start at the last token',
        story:
          'The right-to-left walk starts at D, so C lands on top of D, and the first operator it meets, minus, finds exactly its own two operands on top, the left one uppermost.',
        art: drawn({
          archetype: 'rail',
          caption: 'the right-to-left token sweep',
          // "*+AB-CD" scanned right to left: D and C are filed before "-" is read.
          values: [1, 2, 3, 4, 5, 6, 7],
          labels: ['*', '+', 'A', 'B', '-', 'C', 'D'],
          marks: [5, 6],
          cursors: [{ at: 4, label: 'scan', tone: 'right' }],
          band: { from: 5, to: 6, label: 'C and D already filed' },
          note: 'read right to left',
        }),
        motifIds: PREFIX_TO_POSTFIX_MOTIFS,
      },
      {
        id: 'prefix-to-postfix-first-pop-left',
        title: 'First Pop Left',
        trigger: 'Reverse scan flips the pop order',
        story:
          'Meeting minus, the right-to-left walk takes C off the top first and D second, giving CD minus: postfix evaluation’s rule that the second pop is the left operand comes out mirrored here, where the first pop is.',
        art: drawn({
          archetype: 'cubbies',
          caption: 'first pop is the left operand',
          values: [1, 2, 3, 4, 5, 6, 7],
          labels: ['*', '+', 'A', 'B', '-', 'C', 'D'],
          secondary: [2],
          secondaryLabels: ['operands popped'],
          marks: [5, 6],
          focus: 4,
          band: { label: 'C first, then D, giving CD-' },
          note: 'a then b',
        }),
        motifIds: PREFIX_TO_POSTFIX_MOTIFS,
      },
      {
        id: 'prefix-to-postfix-one-string-left',
        title: 'One String Left',
        trigger: 'Scan ends with a single string',
        story:
          'The right-to-left walk finishes on the star, which takes the two remaining strings off the top — left one first — into AB plus CD minus star, the one string a well-formed prefix expression can leave.',
        art: drawn({
          archetype: 'rail',
          caption: 'one string at the end',
          values: [1, 2, 3, 4, 5, 6, 7],
          labels: ['A', 'B', '+', 'C', 'D', '-', '*'],
          marks: [2, 5, 6],
          band: { from: 0, to: 6, label: 'AB+CD-*' },
          note: 'the only string left',
        }),
        motifIds: PREFIX_TO_POSTFIX_MOTIFS,
      },
    ],
  },
  {
    problem: requireStackQueueProblem('prep-stacks-queues-buildings-with-an-ocean-view'),
    eyebrow: 'Who sees the water',
    method: 'Walk back from the ocean · keep records',
    accent: 'amber',
    requiredMotifIds: OCEAN_VIEW_MOTIFS,
    samples: [
      {
        id: 'ocean-view-back-from-water',
        title: 'Back From Water',
        trigger: 'Start at the ocean, walk inland',
        story:
          'The right-to-left walk starts at the last building, which always sees water, and the trusted maximum behind it — the tallest seen so far — rises to one, a decreasing stack of survivors collapsed into one number.',
        art: drawn({
          archetype: 'skyline',
          caption: 'walk back from the ocean',
          // heights [4,3,2,3,1], ocean on the right; index 4 is recorded first.
          values: [4, 3, 2, 3, 1],
          marks: [4],
          cursors: [{ at: 4, label: 'maxRight 1', tone: 'right' }],
          note: 'the last always sees',
        }),
        motifIds: OCEAN_VIEW_MOTIFS,
      },
      {
        id: 'ocean-view-equal-blocks-view',
        title: 'Equal Blocks View',
        trigger: 'Equal height already blocks it',
        story:
          'Building 1 only ties the trusted maximum 3 that building 3 set, and the right-to-left walk needs strictly taller, so building 1 is blocked; the survivor stack agrees, popping building 1 when building 3 arrives because 3 ≤ 3.',
        art: drawn({
          archetype: 'skyline',
          caption: 'equal height blocks the view',
          values: [4, 3, 2, 3, 1],
          marks: [1, 3],
          cursors: [{ at: 1, label: '3 vs 3', tone: 'right' }],
          bandFit: 'enclose',
          band: { from: 1, to: 3, label: 'not strictly taller' },
          note: 'use >, never ≥',
        }),
        motifIds: OCEAN_VIEW_MOTIFS,
      },
      {
        id: 'ocean-view-records-reversed',
        title: 'Records, Reversed',
        trigger: 'Collected right to left · reverse',
        story:
          'Only record heights survive, so the right-to-left walk collects four, three and zero as the trusted maximum climbs; that one running best stands in for the whole decreasing stack, and reversing gives zero, three, four.',
        art: drawn({
          archetype: 'rail',
          caption: 'reverse the collected indices',
          values: [4, 3, 2, 3, 1],
          labels: ['4', '3', '2', '3', '1'],
          marks: [0, 3, 4],
          hollowMarks: [1, 2],
          cursors: [{ at: 0, label: 'last recorded', tone: 'right' }],
          band: { from: 0, to: 4, label: 'answer 0 · 3 · 4' },
          note: 'reverse at the end',
        }),
        motifIds: [...OCEAN_VIEW_MOTIFS, 'running-best'],
      },
    ],
  },
  {
    problem: requireStackQueueProblem('prep-stacks-queues-find-max-in-sliding-window'),
    eyebrow: 'Every window’s maximum',
    method: 'Deque of indices · back drops, front expires',
    accent: 'ice',
    requiredMotifIds: SLIDING_WINDOW_MAX_MOTIFS,
    samples: [
      {
        id: 'sliding-window-max-back-drops-losers',
        title: 'Back Drops Losers',
        trigger: 'Smaller and older? Never again',
        story:
          'Five arrives and the back of the deque drops every smaller index behind it, because an earlier smaller height can never win a later window of k; the deque stores index tickets, and each enters once and leaves at most once.',
        art: drawn({
          archetype: 'window',
          caption: 'the back drops the dominated',
          // nums [1,3,2,5,4,6], k = 3, at i = 3: 2 and 3 pop, the deque becomes [3].
          values: [1, 3, 2, 5, 4, 6],
          motion: 'slide',
          marks: [3],
          cursors: [
            { at: 3, label: '5 enters', tone: 'left' },
            { at: 2, label: '2 out', tone: 'pivot' },
          ],
          band: { from: 1, to: 3, label: 'window at i = 3' },
          note: 'deque: [3]',
        }),
        motifIds: [...SLIDING_WINDOW_MAX_MOTIFS, 'dominated-drop'],
      },
      {
        id: 'sliding-window-max-front-falls-out',
        title: 'Front Falls Out',
        trigger: 'Front index left the window',
        story:
          'The downhill run drops nobody, so the deque fills with k index tickets, and the front leaves not because it lost but because its index slid out of the window of k; every ticket still enters once and leaves at most once.',
        art: drawn({
          archetype: 'rail',
          caption: 'the front expires by index',
          // nums [6,5,4,3,2], k = 3, at i = 3: index 0 is exactly i − k, so it expires.
          values: [6, 5, 4, 3, 2],
          marks: [1, 2, 3],
          hollowMarks: [0],
          cursors: [
            { at: 3, label: 'i = 3', tone: 'left' },
            { at: 0, label: 'expired', tone: 'pivot' },
          ],
          band: { from: 1, to: 3, label: 'window 1 … 3' },
          note: 'answer 5',
        }),
        motifIds: [...SLIDING_WINDOW_MAX_MOTIFS, 'front-expiry'],
      },
      {
        id: 'sliding-window-max-indices-not-heights',
        title: 'Indices, Not Heights',
        trigger: 'Store the index, read the value',
        story:
          'The deque files index tickets rather than heights, so the front can be tested against the k-window’s left edge and dropped the moment it slides out; each ticket still enters and leaves once.',
        art: drawn({
          archetype: 'window',
          caption: 'index tickets, not heights',
          values: [1, 3, 2, 5, 4, 6],
          labels: ['i0', 'i1', 'i2', 'i3', 'i4', 'i5'],
          motion: 'slide',
          marks: [5],
          cursors: [{ at: 5, label: 'front i5', tone: 'left' }],
          band: { from: 3, to: 5, label: 'window at i = 5' },
          note: 'answers 3 5 5 6',
        }),
        motifIds: [...SLIDING_WINDOW_MAX_MOTIFS, 'front-expiry'],
      },
    ],
  },
  {
    problem: requireStackQueueProblem('prep-stacks-queues-trapping-rain-water'),
    eyebrow: 'Water above the lower side',
    method: 'Two ends · settle the lower wall',
    accent: 'amber',
    requiredMotifIds: RAIN_YARD_MOTIFS,
    samples: [
      {
        id: 'trapping-rain-water-lower-side-settles',
        title: 'Lower Side Settles',
        trigger: 'Advance the shorter wall inward',
        story:
          'Three on the left is the shorter wall, so its own trusted levee alone settles the water: the inward arrows step that side in and one basin fills three deep above the empty slot.',
        art: drawn({
          archetype: 'skyline',
          caption: 'the lower side settles',
          // heights [3,0,2,0,4]: maxL = 3 < maxR = 4, so the left side settles first.
          values: [3, 0, 2, 0, 4],
          marks: [0, 4],
          cursors: [
            { at: 1, label: 'left', tone: 'left' },
            { at: 4, label: 'right', tone: 'right', step: 0 },
          ],
          water: { from: 1, to: 1, level: 3 },
          note: 'add 3 here',
        }),
        motifIds: RAIN_YARD_MOTIFS,
      },
      {
        id: 'trapping-rain-water-raise-then-add',
        title: 'Raise Then Add',
        trigger: 'Update the max before adding',
        story:
          'On the first bar the left pointer meets three, at least maxL = 0, so the trusted levee rises to three and nothing is added; subtracting first would book 0 − 3 = −3 and end at 4 instead of 7.',
        art: drawn({
          archetype: 'skyline',
          caption: 'raise the max, then add',
          values: [3, 0, 2, 0, 4],
          marks: [0],
          cursors: [{ at: 0, label: 'maxL → 3', tone: 'left' }],
          note: 'adds 0, never −3',
        }),
        motifIds: RAIN_YARD_MOTIFS,
      },
      {
        id: 'trapping-rain-water-neither-is-shorter',
        title: 'Neither Is Shorter',
        trigger: 'Equal walls? Pick one side',
        story:
          'Both walls stand two tall, so no shorter wall exists; take the tie one way, and the trusted levee still settles every basin as the inward arrows close, five in all.',
        art: drawn({
          archetype: 'skyline',
          caption: 'equal walls, pick a side',
          // heights [2,0,1,0,2]: min(2,2) fills indices 1, 2 and 3 for 2 + 1 + 2 = 5.
          values: [2, 0, 1, 0, 2],
          marks: [0, 4],
          cursors: [
            { at: 0, label: 'left', tone: 'left' },
            { at: 4, label: 'right', tone: 'right' },
          ],
          water: { from: 1, to: 3, level: 2 },
          note: 'trapped 5',
        }),
        motifIds: RAIN_YARD_MOTIFS,
      },
    ],
  },
  {
    problem: requireStackQueueProblem('prep-stacks-queues-implement-queue-with-max'),
    eyebrow: 'Max in constant time',
    method: 'Queue lane · non-increasing shadow deque',
    accent: 'ice',
    requiredMotifIds: QUEUE_WITH_MAX_MOTIFS,
    samples: [
      {
        id: 'queue-with-max-shadow-of-survivors',
        title: 'Shadow Of Survivors',
        trigger: 'Enqueue pops every smaller back',
        story:
          'Four’s arrival dropped one and three from the back of the shadow lane, since neither can ever win again, so that second structure holds four then the later two while the real lane still serves its front; each value joins the shadow once and leaves it at most once.',
        art: drawn({
          archetype: 'queue',
          caption: 'the shadow keeps survivors',
          // enqueue 3, 1, 4, 2: the shadow deque is 4 then 2.
          values: [3, 1, 4, 2],
          labels: ['3', '1', '4', '2'],
          marks: [2],
          focus: 3,
          cursors: [{ at: 2, label: 'max 4', tone: 'left', step: 0 }],
          band: { from: 2, to: 3, label: 'shadow: 4, 2' },
          note: 'max = 4',
        }),
        motifIds: [...QUEUE_WITH_MAX_MOTIFS, 'amortized-once'],
      },
      {
        id: 'queue-with-max-front-stays-put',
        title: 'Front Stays Put',
        trigger: 'Dequeue pops the shadow only if equal',
        story:
          'Only the front of the lane leaves, and three was already dropped from the shadow’s back as a value that could never win, so the shadow’s own front is four, a different element: it stays, and the maximum still reads four.',
        art: drawn({
          archetype: 'queue',
          caption: 'the real front leaves alone',
          // After dequeue(): the lane is 1, 4, 2 and the shadow deque is untouched.
          values: [1, 4, 2],
          labels: ['1', '4', '2'],
          marks: [1],
          focus: 0,
          cursors: [{ at: 0, label: '3 has left', tone: 'pivot' }],
          band: { from: 1, to: 2, label: 'shadow untouched' },
          note: 'max still 4',
        }),
        motifIds: QUEUE_WITH_MAX_MOTIFS,
      },
      {
        id: 'queue-with-max-twin-maxima',
        title: 'Twin Maxima',
        trigger: 'Duplicates each keep an entry',
        story:
          'Dropping the back only on strict less-than leaves both fives in the shadow lane, so when the front of the real lane serves the first five away, the shadow still holds its twin and answers five.',
        art: drawn({
          archetype: 'queue',
          caption: 'both twins keep a slot',
          // enqueue 5, 2, 5: 2 is dominated, but neither five pops the other.
          values: [5, 2, 5],
          labels: ['5', '2', '5'],
          marks: [0, 2],
          focus: 2,
          cursors: [{ at: 2, label: 'strict <', tone: 'left' }],
          band: { from: 0, to: 2, label: 'neither five drops the other' },
          note: 'max survives one exit',
        }),
        motifIds: QUEUE_WITH_MAX_MOTIFS,
      },
    ],
  },
  {
    problem: requireStackQueueProblem('prep-stacks-queues-implement-stack-with-min'),
    eyebrow: 'Min in constant time',
    method: 'Paired entries · min travels with the value',
    accent: 'amber',
    requiredMotifIds: STACK_WITH_MIN_MOTIFS,
    samples: [
      {
        id: 'stack-with-min-each-plate-remembers',
        title: 'Each Plate Remembers',
        trigger: 'Push stores min(v, top min)',
        story:
          'Seven lands on a top that carries three, so it stores min(7, 3) = 3 beside itself — only a push onto an empty stack skips that read — and the top alone answers the minimum without looking any lower.',
        art: drawn({
          archetype: 'rail',
          caption: 'each plate carries a minimum',
          // push 5, 3, 7, 2 → pairs (5,5), (3,3), (7,3), (2,2).
          values: [5, 3, 7, 2],
          labels: ['5·5', '3·3', '7·3', '2·2'],
          marks: [2],
          cursors: [{ at: 2, label: '7 carries 3', tone: 'left' }],
          band: { from: 0, to: 3, label: 'value · min beneath' },
          note: 'the top answers min',
        }),
        motifIds: STACK_WITH_MIN_MOTIFS,
      },
      {
        id: 'stack-with-min-pop-restores-it',
        title: 'Pop Restores It',
        trigger: 'Popping brings back the old min',
        story:
          'Removing the two takes the minimum it carried with it, so the new top — the only entry reachable — already answers three, while a single tracking variable would have had nothing to restore it from.',
        art: drawn({
          archetype: 'rail',
          caption: 'the previous minimum returns',
          values: [5, 3, 7],
          labels: ['5·5', '3·3', '7·3'],
          marks: [2],
          cursors: [{ at: 2, label: 'min 3', tone: 'left' }],
          band: { from: 0, to: 2, label: 'value · min beneath' },
          note: '2 popped, min 3',
        }),
        motifIds: STACK_WITH_MIN_MOTIFS,
      },
      {
        id: 'stack-with-min-twin-floors',
        title: 'Twin Floors',
        trigger: 'Duplicate minima each keep a slot',
        story:
          'Two twos each carry their own two, because every push records the minimum at or beneath it, so popping the top two leaves the five below still carrying two, and the new top still answers two.',
        art: drawn({
          archetype: 'rail',
          caption: 'value · min beneath',
          // push 2, 5, 2 → pairs (2,2), (5,2), (2,2); popping the top keeps min = 2.
          values: [2, 5, 2],
          labels: ['2·2', '5·2', '2·2'],
          marks: [0, 2],
          cursors: [{ at: 2, label: 'pop me', tone: 'pivot' }],
          band: { from: 0, to: 2, label: 'min survives the pop' },
          note: 'min stays 2',
        }),
        motifIds: STACK_WITH_MIN_MOTIFS,
      },
    ],
  },
] as const satisfies readonly SceneBookEntry[];
