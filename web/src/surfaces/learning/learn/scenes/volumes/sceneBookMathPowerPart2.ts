import { requireMathPowerProblem } from '../problems/sceneMathPowerProblems';
import type { SceneMotifId } from '../sceneMotifs';
import { drawn, type SceneBookEntry } from '../sceneBookTypes';

const VISIBLE_POINTS_MOTIFS = [
  'angle-order',
  'wrapped-angles',
  'elastic-window',
] as const satisfies readonly SceneMotifId[];

const RANDOM_NUMBER_MOTIFS = [
  'uniform-draw',
  'closed-form',
  'answer-domain',
] as const satisfies readonly SceneMotifId[];

const RANDOM_FREE_SLOT_MOTIFS = [
  'gap-index',
  'uniform-draw',
  'rejection-redraw',
] as const satisfies readonly SceneMotifId[];

const EVEN_SPLIT_MOTIFS = [
  'rising-even-weights',
  'greedy-single-state',
  'running-total',
] as const satisfies readonly SceneMotifId[];

const COOKING_TIME_MOTIFS = [
  'radix-place',
  'digit-peel',
  'running-best',
] as const satisfies readonly SceneMotifId[];

export const MATH_POWER_SCENE_ENTRIES_PART_2 = [
  {
    problem: requireMathPowerProblem('prep-math-maximum-number-of-visible-points'),
    eyebrow: 'Everything becomes an angle',
    method: 'atan2 sort · widest wedge window',
    accent: 'amber',
    requiredMotifIds: VISIBLE_POINTS_MOTIFS,
    samples: [
      {
        id: 'visible-points-dial',
        title: 'The Dial',
        trigger: 'Angles about the location, not coords',
        story:
          'Standing at [1,1], the points (2,1), (2,2) and (3,3) hang on the dial at 0°, 45° and 45°, and one 90° wedge laid over that 45° arc covers all three at once for an answer of 3.',
        art: drawn({
          archetype: 'ring',
          caption: 'three points, one wedge',
          // A dial in 45° steps (the ring spaces its cells evenly); each point hangs
          // at its atan2 angle about [1,1]: (2,1) at 0°, (2,2) and (3,3) at 45°.
          values: [0, 45, 90, 135, 180, 225, 270, 315],
          labels: ['0°', '45°', '90°', '135°', '180°', '225°', '270°', '315°'],
          marks: [0, 1],
          cursors: [
            { at: 0, label: '(2,1)', tone: 'read' },
            { at: 1, label: '(2,2) (3,3)', tone: 'read' },
          ],
          band: { from: 0, to: 2, label: '90° wedge' },
          note: '3 visible',
        }),
        motifIds: [...VISIBLE_POINTS_MOTIFS, 'sort-then-scan'],
      },
      {
        id: 'visible-points-second-lap',
        title: 'Second Lap',
        trigger: 'Staple every angle + 360 behind',
        story:
          'The sorted angles 0, 45 and 45 get a second lap of 360, 405 and 405 stapled behind them, and the widest frame whose ends differ by at most 90° closes on the first three cells — the copies exist so a wedge may cross the seam.',
        art: drawn({
          archetype: 'window',
          caption: 'the list runs twice',
          // The sorted angles, then the same angles plus a full turn.
          values: [0, 45, 45, 360, 405, 405],
          labels: ['0', '45', '45', '360', '405', '405'],
          marks: [0, 1, 2],
          motion: 'slide',
          cursors: [
            { at: 0, label: 'left', tone: 'left' },
            { at: 2, label: 'right', tone: 'right' },
          ],
          band: { from: 0, to: 2, label: '45 − 0 ≤ 90' },
          note: 'widest run: 3',
        }),
        motifIds: [...VISIBLE_POINTS_MOTIFS, 'running-best'],
      },
      {
        id: 'visible-points-seam-gap',
        title: 'Seam Gap',
        trigger: '358° apart? Look on the next lap',
        story:
          'Points at 179° and −179° stand two degrees apart, yet the raw sorted pair reports a gap of 358°, so a 13° field of view answers 1 until the +360 copy sets 181 beside 179 and the window closes on both.',
        art: drawn({
          archetype: 'rail',
          caption: 'the copy closes the gap',
          // Two angles, then their second-lap copies.
          values: [-179, 179, 181, 539],
          labels: ['−179°', '179°', '181°', '539°'],
          marks: [1, 2],
          cursors: [{ at: 0, label: 'raw gap 358°', tone: 'read', step: 0 }],
          band: { from: 1, to: 2, label: '2° apart on lap two' },
          note: 'answers 2, not 1',
        }),
        motifIds: [...VISIBLE_POINTS_MOTIFS, 'wrap-seam'],
      },
    ],
  },
  {
    problem: requireMathPowerProblem('prep-math-random-number'),
    eyebrow: 'Both ends of the range',
    method: 'One draw · span counts min and max',
    accent: 'ice',
    requiredMotifIds: RANDOM_NUMBER_MOTIFS,
    samples: [
      {
        id: 'random-number-six-faces',
        title: 'Six Faces',
        trigger: 'Count the slots, then draw once',
        story:
          'The range [3, 8] is six numbered cubbies rather than five, and the single draw under seed 7 (Intn(6) = 2) drops into the cubby holding 5, each cubby carrying the same one-in-six chance because the count takes in both ends.',
        art: drawn({
          archetype: 'cubbies',
          caption: 'six slots, one draw',
          // Every value the range can produce, one cubby each.
          values: [3, 4, 5, 6, 7, 8],
          labels: ['3', '4', '5', '6', '7', '8'],
          marks: [2],
          focus: 2,
          secondary: [5],
          secondaryLabels: ['seed 7 draws'],
          band: { label: 'span = 8 − 3 + 1 = 6' },
          note: 'pick = 5',
        }),
        motifIds: [...RANDOM_NUMBER_MOTIFS, 'overflow-guard'],
      },
      {
        id: 'random-number-offset-map',
        title: 'Offset Map',
        trigger: 'min + Intn(span) · nothing else',
        story:
          'The generator hands back a raw 0 through 5 and adding min slides that whole row onto 3 through 8, so raw 0 becomes 3 and raw 5 becomes 8 — a one-to-one map in which no answer is reachable by two draws.',
        art: drawn({
          archetype: 'rail',
          caption: 'slide the row by min',
          // The raw draw domain [0, span), each cell labelled with where it lands.
          values: [0, 1, 2, 3, 4, 5],
          labels: ['0→3', '1→4', '2→5', '3→6', '4→7', '5→8'],
          marks: [0, 5],
          cursors: [{ at: 0, label: 'raw 0', tone: 'read', step: 1 }],
          band: { from: 0, to: 5, label: 'six raw faces, six answers' },
          note: 'bijection',
        }),
        motifIds: [...RANDOM_NUMBER_MOTIFS, 'count-as-index'],
      },
      {
        id: 'random-number-lost-ceiling',
        title: 'Lost Ceiling',
        trigger: 'No +1? The top never comes up',
        story:
          'Dropping the +1 draws Intn(5) across [3, 8], so a census of many draws grows five even columns and one that never fills at all: 8 simply never appears, and the same expression on [10, 4] asks for Intn(−6).',
        art: drawn({
          archetype: 'tally',
          caption: 'one column never fills',
          // Draw counts per outcome under the off-by-one span.
          values: [4, 4, 4, 4, 4, 0],
          labels: ['3', '4', '5', '6', '7', '8'],
          marks: [5],
          band: { from: 0, to: 5 },
          note: '8 unreachable',
        }),
        motifIds: RANDOM_NUMBER_MOTIFS,
      },
    ],
  },
  {
    problem: requireMathPowerProblem('prep-math-random-number-not-in-array'),
    eyebrow: 'Seats with holes in them',
    method: 'Free-slot walk · the kth without the gaps',
    accent: 'amber',
    requiredMotifIds: RANDOM_FREE_SLOT_MOTIFS,
    samples: [
      {
        id: 'random-not-in-array-free-seats',
        title: 'Free Seats',
        trigger: 'Count what is free, walk to the kth',
        story:
          'Seats 0 through 6 with 1, 3 and 5 knocked out leave four free ones, and the sweep counts 0, 2 and 4 as it passes so k = 2 stops on seat 4 — nothing is ever rolled and rerolled against the blocked list.',
        art: drawn({
          archetype: 'sweep',
          caption: 'skip the blocked seats',
          // Every slot in [0, max]; the blocked ones are drawn as holes.
          values: [0, 1, 2, 3, 4, 5, 6],
          labels: ['0', '1', '2', '3', '4', '5', '6'],
          marks: [4],
          hollowMarks: [1, 3, 5],
          cursors: [{ at: 4, label: 'k = 2 lands', tone: 'write' }],
          band: { from: 0, to: 4, label: 'available = 7 − 3 = 4' },
          note: 'answer 4',
        }),
        motifIds: [...RANDOM_FREE_SLOT_MOTIFS, 'seen-set'],
      },
      {
        id: 'random-not-in-array-renumber',
        title: 'Renumber',
        trigger: 'Free rank, not seat number',
        story:
          'Once the blocked seats lose their numbers the row renumbers 0, ×, 1, ×, 2, ×, 3, so free rank 2 and seat 4 are one and the same place, exactly as rank 1 is seat 3 when max is 4 and 0 and 2 are blocked.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'ranks ignore the gaps',
          // Top lane: the seat number. Bottom lane: its rank among free seats.
          values: [0, 1, 2, 3, 4, 5, 6],
          labels: ['0', '1', '2', '3', '4', '5', '6'],
          secondary: [0, -1, 1, -1, 2, -1, 3],
          secondaryLabels: ['0', '×', '1', '×', '2', '×', '3'],
          marks: [4],
          secondaryMarks: [4],
          band: { from: 0, to: 6 },
          note: 'rank 2 = seat 4',
        }),
        motifIds: [...RANDOM_FREE_SLOT_MOTIFS, 'count-as-index'],
      },
      {
        id: 'random-not-in-array-off-by-one',
        title: 'Off By One Seat',
        trigger: 'k counts from 0 · stop on equality',
        story:
          'The four free seats are 0, 2, 4 and 6, so a counter that opens at one rather than zero stops on seat 2 for k = 2 — one seat early — where the walk should keep going until two free seats already lie behind it, landing on 4.',
        art: drawn({
          archetype: 'rail',
          caption: 'the kth is zero-based',
          // The free seats alone, in order; rank 2 is seat 4, rank 1 is seat 2.
          values: [0, 2, 4, 6],
          labels: ['seat 0', 'seat 2', 'seat 4', 'seat 6'],
          marks: [2],
          cursors: [{ at: 1, label: 'one-based stops', tone: 'pivot', step: 0 }],
          band: { from: 2, to: 2, label: 'k = 2 → seat 4' },
          note: 'not seat 2',
        }),
        motifIds: RANDOM_FREE_SLOT_MOTIFS,
      },
    ],
  },
  {
    problem: requireMathPowerProblem('prep-math-maximum-split-of-positive-even-integers'),
    eyebrow: 'Rising evens, one leftover',
    method: 'Greedy 2, 4, 6 · fold the remainder',
    accent: 'ice',
    requiredMotifIds: EVEN_SPLIT_MOTIFS,
    samples: [
      {
        id: 'even-split-drain-twelve',
        title: 'Drain Twelve',
        trigger: 'Take 2, then 4, then 6',
        story:
          'Twelve falls to 10 after taking 2, to 6 after taking 4 and to 0 after taking 6, so the rungs land exactly on empty and the split [2,4,6] carries no leftover to fold anywhere.',
        art: drawn({
          archetype: 'ladder',
          caption: 'the remainder lands on 0',
          // What is still owed after each rising even is taken.
          values: [12, 10, 6, 0],
          labels: ['12', '−2 → 10', '−4 → 6', '−6 → 0'],
          marks: [3],
          focus: 3,
          cursors: [{ at: 3, label: 'exact', tone: 'write', step: 0 }],
          band: { label: 'three parts, nothing left over' },
          note: '[2,4,6]',
        }),
        motifIds: [...EVEN_SPLIT_MOTIFS, 'expected-total'],
      },
      {
        id: 'even-split-leftover-rides',
        title: 'Leftover Rides',
        trigger: 'Remainder joins the largest part',
        story:
          'Fourteen takes 2, 4 and 6 and still holds 2, which is far too small to buy the next even 8, so that leftover climbs onto the tallest bar and the census closes at 2, 4 and 8 instead of a fourth column.',
        art: drawn({
          archetype: 'tally',
          caption: 'the last bar grows',
          // The parts returned for finalSum 14, after the fold.
          values: [2, 4, 8],
          labels: ['2', '4', '6 + 2'],
          marks: [2],
          band: { from: 1, to: 2 },
          note: 'three parts, not four',
        }),
        motifIds: [...EVEN_SPLIT_MOTIFS, 'largest-first'],
      },
      {
        id: 'even-split-odd-never-balances',
        title: 'Odd Never Balances',
        trigger: 'finalSum odd? Return empty now',
        story:
          'Seven sits on one pan and any pile of distinct even parts sits on the other, and because every sum of evens is itself even the beam can never level, so 7 answers the empty list before a single part is taken.',
        art: drawn({
          archetype: 'scale',
          caption: 'parity refuses to level',
          // Two pans: the odd target against any pile of rising evens.
          values: [3, 4],
          labels: ['finalSum 7', '2 + 4 + …'],
          band: { label: 'an even pile never makes 7' },
          note: 'answers []',
        }),
        motifIds: [...EVEN_SPLIT_MOTIFS, 'expected-total'],
      },
    ],
  },
  {
    problem: requireMathPowerProblem('prep-math-minimum-cost-to-set-cooking-time'),
    eyebrow: 'Two spellings, one keypad',
    method: 'Enumerate 2 candidates · price each walk',
    accent: 'amber',
    requiredMotifIds: COOKING_TIME_MOTIFS,
    samples: [
      {
        id: 'cooking-time-two-spellings',
        title: 'Two Spellings',
        trigger: '600s is 10:00 or 9:60',
        story:
          'Six hundred seconds spells either 1000 as ten minutes flat or 960 as nine minutes and sixty seconds, and with startAt 1, moveCost 2 and pushCost 1 those two walks price out at 6 and 9, so 6 is the answer.',
        art: drawn({
          archetype: 'modes',
          caption: 'price both, keep the smaller',
          // The cost of each legal spelling of 600 seconds.
          values: [6, 9],
          labels: ['1000', '960'],
          secondaryLabels: ['other spelling'],
          marks: [0],
          focus: 0,
          band: { label: 'mm in 0…99, ss in 0…99' },
          note: 'min cost 6',
        }),
        motifIds: [...COOKING_TIME_MOTIFS, 'named-states', 'closed-form'],
      },
      {
        id: 'cooking-time-finger-walk',
        title: 'Finger Walk',
        trigger: 'Pay a move only when the digit changes',
        story:
          'The finger starts on key 1 and pushes it where it stands, slides once to key 0 and pushes there three times running, so 1000 costs one move of 2 plus four pushes of 1, which is 6.',
        art: drawn({
          archetype: 'cubbies',
          caption: 'one move, four pushes',
          // The ten keys; only two of them are ever touched.
          values: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
          labels: ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'],
          marks: [0, 1],
          focus: 0,
          secondary: [1],
          secondaryLabels: ['finger starts'],
          cursors: [{ at: 1, label: 'push 1', tone: 'write', step: 0 }],
          band: { label: '1 → 0 is the only move' },
          note: 'cost 6',
        }),
        motifIds: [...COOKING_TIME_MOTIFS, 'greedy-single-state'],
      },
      {
        id: 'cooking-time-padded-zeros',
        title: 'Padded Zeros',
        trigger: 'Never type a leading zero',
        story:
          'Target 76 with startAt 0, moveCost 1 and pushCost 2 spells 76 for six, but padding the display out to four digits types 0076 and buys two pushes that change nothing on screen, reporting 10 for a walk worth 6.',
        art: drawn({
          archetype: 'rail',
          caption: 'two pushes bought nothing',
          // The padded spelling: the first two digits are pure waste.
          values: [0, 0, 7, 6],
          labels: ['0', '0', '7', '6'],
          marks: [0, 1],
          cursors: [{ at: 2, label: 'the real first digit', tone: 'read', step: 0 }],
          band: { from: 0, to: 1, label: '+4 wasted' },
          note: 'cost 10, not 6',
        }),
        motifIds: [...COOKING_TIME_MOTIFS, 'closed-form'],
      },
    ],
  },
] as const satisfies readonly SceneBookEntry[];
