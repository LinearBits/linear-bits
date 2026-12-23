import { requireMathPowerProblem } from '../problems/sceneMathPowerProblems';
import type { SceneMotifId } from '../sceneMotifs';
import { drawn, type SceneBookEntry } from '../sceneBookTypes';

const POWX_N_MOTIFS = [
  'halving-exponent',
  'odd-exponent-tax',
  'shift-ladder',
] as const satisfies readonly SceneMotifId[];

const POWER_XY_MOTIFS = [
  'halving-exponent',
  'odd-exponent-tax',
  'bit-lamps',
] as const satisfies readonly SceneMotifId[];

const SQUARE_ROOT_MOTIFS = [
  'integer-root-window',
  'midpoint-probe',
  'answer-space',
] as const satisfies readonly SceneMotifId[];

const K_CLOSEST_MOTIFS = [
  'squared-distance',
  'derived-key',
  'running-best',
] as const satisfies readonly SceneMotifId[];

export const MATH_POWER_SCENE_ENTRIES_PART_1 = [
  {
    problem: requireMathPowerProblem('powx-n-core'),
    eyebrow: 'Ten multiplies become four',
    method: 'Binary exponentiation · only odd turns pay',
    accent: 'amber',
    requiredMotifIds: POWX_N_MOTIFS,
    samples: [
      {
        id: 'powx-n-fold-the-exponent',
        title: 'Fold The Exponent',
        trigger: 'Exponent halves · base squares',
        story:
          'Raising 2 to the 10th, the exponent falls 10, 5, 2, 1 while the base climbs the rungs 2, 4, 16, 256, so four squarings stand in for ten multiplications and the walk is over in four turns.',
        art: drawn({
          archetype: 'ladder',
          caption: 'four rungs, not ten',
          // The base after k squarings: x, x², x⁴, x⁸.
          values: [2, 4, 16, 256],
          labels: ['2', '4', '16', '256'],
          // The turns whose exponent is odd — those are the rungs the result claims.
          marks: [1, 3],
          focus: 3,
          cursors: [
            { at: 1, label: 'n=5 odd', tone: 'pivot' },
            { at: 3, label: 'n=1 odd', tone: 'pivot' },
          ],
          band: { label: 'exponent 10 → 5 → 2 → 1' },
          note: 'x, x², x⁴, x⁸',
        }),
        motifIds: POWX_N_MOTIFS,
      },
      {
        id: 'powx-n-odd-pays-a-factor',
        title: 'Odd Pays A Factor',
        trigger: 'Exponent odd? Bank this square',
        story:
          'Only the two odd turns bank anything, so the result sits at 1, takes 4 when n is 5, holds flat through n = 2, and takes 256 when n is 1 — and 4 × 256 is the same 1024 ten multiplications would have spelled.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'two banked squares',
          // Top lane: the exponent as it halves.
          values: [10, 5, 2, 1],
          labels: ['n=10', 'n=5', 'n=2', 'n=1'],
          // Bottom lane: the running result after that turn.
          secondary: [1, 4, 4, 1024],
          secondaryLabels: ['res 1', 'res 4', 'res 4', 'res 1024'],
          marks: [1, 3],
          secondaryMarks: [1, 3],
          cursors: [{ at: 3, label: '4 × 256', tone: 'write', lane: 'bottom', step: 0 }],
          band: { from: 1, to: 3 },
          note: '1024',
        }),
        motifIds: [...POWX_N_MOTIFS, 'bit-lamps'],
      },
      {
        id: 'powx-n-negative-flip',
        title: 'Negative Flip',
        trigger: 'n < 0? Invert exactly once',
        story:
          'For 2 to the −3 the walk only sees |n| = 3: flip the base to 0.5 once and it banks 0.5 × 0.25 = 0.125, which is 1 / 2³, while negating a 32-bit −2147483648 lands back on itself and returns a flat 1.',
        art: drawn({
          archetype: 'scale',
          caption: 'invert exactly once',
          // Left pan: the magnitude x^|n|. Right pan: its reciprocal, which is x^n.
          values: [3, 1],
          labels: ['2³ = 8', '1 / 8 = 0.125'],
          band: { label: 'n = −3 tips the pan once' },
          note: 'one flip, outside the loop',
        }),
        motifIds: [...POWX_N_MOTIFS, 'sign-flip', 'overflow-guard'],
      },
    ],
  },
  {
    problem: requireMathPowerProblem('prep-math-power-x-of-y'),
    eyebrow: 'The exponent is a bit string',
    method: 'Bit loop · claim, square, shift',
    accent: 'ice',
    requiredMotifIds: POWER_XY_MOTIFS,
    samples: [
      {
        id: 'power-xy-lamp-row',
        title: 'Lamp Row',
        trigger: 'Read exp in binary · 10 is 1010',
        story:
          'Exponent 10 lights the lamps 1010, so the two turns whose lamp burns claim the squares 4 and 256, while on a dark lamp the base still squares but nothing is multiplied in, and 4 × 256 spells 1024 without a third multiply.',
        art: drawn({
          archetype: 'rail',
          caption: 'lit lamps claim squares',
          // The bits of 10 as written, highest first: 1, 0, 1, 0 (the lowest bit is read first).
          values: [1, 0, 1, 0],
          labels: ['1', '0', '1', '0'],
          marks: [0, 2],
          cursors: [
            { at: 2, label: '×4', tone: 'write', step: 0 },
            { at: 0, label: '×256', tone: 'write', step: 0 },
          ],
          band: { from: 0, to: 3, label: '10 = 8 + 2' },
          note: 'res = 1024',
        }),
        motifIds: [...POWER_XY_MOTIFS, 'shift-ladder', 'lowest-bit'],
      },
      {
        id: 'power-xy-base-ladder',
        title: 'Base Ladder',
        trigger: 'Base squares even on a dark bit',
        story:
          'Exponent 5 falls 5, 2, 1 while the base squares 3, 9, 81, and only the two odd turns bank their base, so the answer reads straight off as 3 × 81 = 243 with the middle 9 squared but never multiplied in.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'the base squares every turn',
          // Top lane: the exponent as it halves. Bottom lane: the base at that turn.
          values: [5, 2, 1],
          labels: ['exp 5', 'exp 2', 'exp 1'],
          secondary: [3, 9, 81],
          secondaryLabels: ['3', '9', '81'],
          marks: [0, 2],
          secondaryMarks: [0, 2],
          cursors: [{ at: 2, label: '3 × 81', tone: 'write', lane: 'bottom', step: 0 }],
          band: { from: 0, to: 2 },
          note: '3^5 = 243',
        }),
        motifIds: [...POWER_XY_MOTIFS, 'shift-ladder'],
      },
      {
        id: 'power-xy-dropped-top-bit',
        title: 'Dropped Top Bit',
        trigger: 'Exit on exp == 0, never exp == 1',
        story:
          'The result rungs for 3^5 climb 1, 3, 3, 243, and a loop that quits while the exponent is still 1 stops on the third rung holding 3, throwing away the 81 the base had already squared itself into.',
        art: drawn({
          archetype: 'ladder',
          caption: 'the last rung is never climbed',
          // res after each turn; the fourth rung is the one the buggy exit test loses.
          values: [1, 3, 3, 243],
          labels: ['res 1', '×3', 'skip', '×81'],
          marks: [1],
          secondaryMarks: [2],
          focus: 3,
          cursors: [{ at: 2, label: 'exp = 1 exits', tone: 'pivot' }],
          band: { label: 'the buggy loop answers 3' },
          note: 'need 243',
        }),
        motifIds: [...POWER_XY_MOTIFS, 'lowest-bit'],
      },
    ],
  },
  {
    problem: requireMathPowerProblem('prep-math-square-root'),
    eyebrow: 'Guess the root, not the index',
    method: 'Binary search · keep the last that fits',
    accent: 'amber',
    requiredMotifIds: SQUARE_ROOT_MOTIFS,
    samples: [
      {
        id: 'sqrt-two-stakes',
        title: 'Two Stakes',
        trigger: 'Search 1…x/2 for the root itself',
        story:
          'Hunting the root of 16, the two stakes stand at 1 and 8, the probe lands on 4, and because 4 ≤ 16 / 4 the left stake jumps past it — one probe retires four candidates instead of one.',
        art: drawn({
          archetype: 'window',
          caption: 'stakes at 1 and 8',
          // Every integer candidate for √16; no root of x ≥ 4 exceeds x / 2.
          values: [1, 2, 3, 4, 5, 6, 7, 8],
          labels: ['1', '2', '3', '4', '5', '6', '7', '8'],
          marks: [3],
          motion: 'inward',
          cursors: [
            { at: 0, label: 'lo', tone: 'left' },
            { at: 3, label: 'mid 4', tone: 'pivot' },
            { at: 7, label: 'hi', tone: 'right' },
          ],
          band: { from: 0, to: 7, label: 'x = 16 · candidates 1…8' },
          note: 'answers 4',
        }),
        motifIds: [...SQUARE_ROOT_MOTIFS, 'halving-window', 'straddling-bounds'],
      },
      {
        id: 'sqrt-last-that-fits',
        title: 'Last That Fits',
        trigger: 'Floor it · bank the passing mid',
        story:
          'For x = 8 the candidate squares read 1, 4, 9, 16, so the test flips between 2 and 3, and the answer is the last candidate that passed — 2, not the 3 whose square overshoots by a single unit.',
        art: drawn({
          archetype: 'rail',
          caption: 'the test flips after 2',
          // mid², candidate by candidate, against x = 8.
          values: [1, 4, 9, 16],
          labels: ['1² = 1', '2² = 4', '3² = 9', '4² = 16'],
          marks: [0, 1],
          cursors: [{ at: 1, label: 'ans = 2', tone: 'write', step: 0 }],
          band: { from: 0, to: 1, label: 'the passing prefix' },
          note: 'floor √8 = 2',
        }),
        motifIds: [
          ...SQUARE_ROOT_MOTIFS,
          'first-true-boundary',
          'feasibility-test',
          'monotone-measure',
        ],
      },
      {
        id: 'sqrt-empty-range',
        title: 'Empty Range',
        trigger: 'x < 2? Answer before you search',
        story:
          'Every x from 2 upward gets its root out of the range 1…x/2, but x = 0 and x = 1 make hi = 0, so lo already sits past hi, no midpoint is ever probed, and the seed ans = 1 comes back — right for 1 by luck, wrong for 0.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'x = 0 and 1 are never searched',
          // Top lane: the input. Bottom lane: what the unguarded [1, x/2] search returns
          // with the primary's seed ans = 1.
          values: [0, 1, 2, 3, 4, 5],
          labels: ['x=0', 'x=1', 'x=2', 'x=3', 'x=4', 'x=5'],
          secondary: [1, 1, 1, 1, 2, 2],
          secondaryLabels: ['1 ✗', '1', '1', '1', '2', '2'],
          marks: [0],
          secondaryMarks: [0],
          cursors: [{ at: 0, label: 'hi = 0', tone: 'right', step: 0 }],
          band: { from: 0, to: 1 },
          note: '√0 = 0',
        }),
        motifIds: [...SQUARE_ROOT_MOTIFS, 'kept-half'],
      },
    ],
  },
  {
    problem: requireMathPowerProblem('prep-math-k-closest-points-to-origin'),
    eyebrow: 'The root never changes the order',
    method: 'Squared score · sort it or cap a heap',
    accent: 'ice',
    requiredMotifIds: K_CLOSEST_MOTIFS,
    samples: [
      {
        id: 'kclosest-square-the-key',
        title: 'Square The Key',
        trigger: 'Score x² + y² · skip the sqrt',
        story:
          'The points (3,3), (5,-1) and (-2,4) score 18, 26 and 20, and because squaring keeps the order intact the two smallest scores name the two nearest points without one square root ever being taken.',
        art: drawn({
          archetype: 'rail',
          caption: 'scores, not distances',
          // x² + y² for each point, in input order.
          values: [18, 26, 20],
          labels: ['(3,3) 18', '(5,-1) 26', '(-2,4) 20'],
          marks: [0, 2],
          cursors: [{ at: 1, label: 'farthest', tone: 'read', step: 0 }],
          band: { from: 0, to: 2, label: 'k = 2 keeps 18 and 20' },
          note: 'no roots taken',
        }),
        motifIds: [...K_CLOSEST_MOTIFS, 'sort-then-scan'],
      },
      {
        id: 'kclosest-capped-dock',
        title: 'Capped Dock',
        trigger: 'Dock full? Evict its worst crate',
        story:
          'A dock capped at two holds 26 and 18 with the worst score sitting on the dome, so the arriving 20 knocks 26 off and the dock closes on 18 and 20 — n log k of work rather than a full sort of every point.',
        art: drawn({
          archetype: 'heap',
          caption: 'worst score on the dome',
          // The k-capped max-heap at the moment 20 arrives.
          values: [26, 18],
          labels: ['26', '18'],
          marks: [0],
          secondary: [18, 20],
          secondaryLabels: ['18', '20'],
          cursors: [{ at: 0, label: '20 < 26', tone: 'pivot' }],
          band: { label: 'the dock after the swap' },
          note: 'k = 2',
        }),
        motifIds: [...K_CLOSEST_MOTIFS, 'bounded-heap', 'largest-first'],
      },
      {
        id: 'kclosest-manhattan-tie',
        title: 'Manhattan Tie',
        trigger: 'Never rank by |x| + |y|',
        story:
          'Trading x² + y² for |x| + |y| scores all three points 6, 6 and 6, so a stable sort leaves them exactly where they started and k = 2 returns (3,3) and (5,-1), while the squared scores 18, 26, 20 pick (-2,4) as the runner-up.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'a tie that is not a tie',
          // Top lane: squared Euclidean scores. Bottom lane: the Manhattan imposters.
          values: [18, 26, 20],
          labels: ['18', '26', '20'],
          secondary: [6, 6, 6],
          secondaryLabels: ['6', '6', '6'],
          marks: [0, 2],
          secondaryMarks: [0, 1],
          band: { from: 0, to: 2 },
          note: 'wrong pair below',
        }),
        motifIds: [...K_CLOSEST_MOTIFS, 'sort-then-scan'],
      },
    ],
  },
] as const satisfies readonly SceneBookEntry[];
