import type { SceneMotifId } from '../sceneMotifs';
import { drawn, requireMemoryProblem, type SceneBookEntry } from '../sceneBookTypes';

const MAX_SUM_K_MOTIFS = [
  'fixed-window',
  'enter-exit-meter',
  'running-best',
] as const satisfies readonly SceneMotifId[];

const WINDOW_DRILL_MOTIFS = [
  'fixed-window',
  'enter-exit-meter',
  'running-best',
] as const satisfies readonly SceneMotifId[];

const LONGEST_UNIQUE_MOTIFS = [
  'elastic-window',
  'seen-set',
  'duplicate-alarm',
  'window-jump',
  'running-best',
] as const satisfies readonly SceneMotifId[];

/**
 * The Windows Train: two fixed-car twins — seed-then-slide, then the
 * enter/exit/compare drill — followed by the accordion car that jumps its wall.
 */
export const WINDOW_SCENE_ENTRIES = [
  {
    problem: requireMemoryProblem('prep-arrays-max-sum-of-subarray-size-k'),
    eyebrow: 'Fixed window, size k',
    method: 'Fixed k-car · seed once, then slide',
    accent: 'amber',
    requiredMotifIds: MAX_SUM_K_MOTIFS,
    samples: [
      {
        id: 'max-sum-k-seeded-car',
        title: 'Seeded K-Car',
        trigger: 'Seed the best from a real window',
        story:
          'A glowing k-seat car loads the first k parcels and sets its meter to their sum — that seed is the baseline max. No sliding until the first complete window exists.',
        art: drawn({
          archetype: 'window',
          caption: 'seed the debt run',
          values: [-2, -1, -5, -1, -3, -2, -1],
          band: { from: 0, to: 2, label: 'k = 3 seats' },
          marks: [0, 1, 2],
          cursors: [{ at: 2, label: 'right', tone: 'right', step: 1 }],
          note: 'sum = -8, not 0',
        }),
        motifIds: MAX_SUM_K_MOTIFS,
      },
      {
        id: 'max-sum-k-swap-slide',
        title: 'Parcel Swap Slide',
        trigger: 'Add the entrant, subtract the leaver',
        story:
          'Car shifts one seat: new parcel boards (add), old parcel hops off (subtract). The meter never recounts all k — that add/subtract is the sliding-window solution.',
        art: drawn({
          archetype: 'rail',
          caption: 'add right, drop left',
          values: [2, 1, 5, 1, 3, 2, 1],
          band: { from: 2, to: 4, label: 'k = 3 seats' },
          marks: [2, 3, 4],
          cursors: [
            { at: 1, label: 'exit', tone: 'left' },
            { at: 4, label: 'enter', tone: 'read' },
          ],
          note: 'drop 1, add 3',
        }),
        motifIds: [...MAX_SUM_K_MOTIFS, 'read-scout'],
      },
      {
        id: 'max-sum-k-winner-skyline',
        title: 'Winning Car Skyline',
        trigger: 'Best of every k-car wins',
        story:
          'After each slide the conductor compares the meter to the best-so-far lantern: best = max(best, windowSum). On this skyline the car over 5 · 1 · 3 wins with 9.',
        art: drawn({
          archetype: 'skyline',
          bandFit: 'enclose',
          caption: 'the winning car',
          values: [2, 1, 5, 1, 3, 2, 1],
          band: { from: 2, to: 4, label: 'best k-car' },
          marks: [2, 3, 4],
          cursors: [
            { at: 2, label: 'left', tone: 'left' },
            { at: 4, label: 'right', tone: 'right', step: 1 },
          ],
          note: 'best = 9',
        }),
        motifIds: MAX_SUM_K_MOTIFS,
      },
    ],
  },
  {
    problem: requireMemoryProblem('max-subarray-sum-k'),
    eyebrow: 'Second fixed-window drill',
    method: 'Running window total · enter, exit, compare',
    accent: 'ice',
    requiredMotifIds: WINDOW_DRILL_MOTIFS,
    samples: [
      {
        id: 'window-drill-shift-lanes',
        title: 'Station Shift Drill',
        trigger: 'Exit one, enter one, size holds',
        story:
          'Two-seat car. Conductor chants enter (add boarding), exit (subtract leaving), compare (vs best). Size stays k; only the endpoints change — the drill is the code.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'exit one, enter one',
          values: [1, 3, 2, 6, -1, 2, 3],
          secondary: [1, 3, 2, 6, -1, 2, 3],
          // Order matters: gate lines pair marks[i] with secondaryMarks[i], so 2→2 draws the
          // parcel that stays and 1→3 draws the single exit-for-entrant trade.
          marks: [2, 1],
          secondaryMarks: [2, 3],
          band: { from: 1, to: 3 },
          cursors: [
            { at: 1, label: 'exit', tone: 'left' },
            { at: 3, label: 'enter', tone: 'read', lane: 'bottom' },
          ],
          note: 'sum 5 → 8',
        }),
        motifIds: WINDOW_DRILL_MOTIFS,
      },
      {
        id: 'window-drill-total-board',
        title: 'Station Total Board',
        trigger: 'One total per station, compare',
        story:
          'Before any shift, the board writes the sum of seats 0…k−1 as the champion. Later slides only challenge that number — never recompute from scratch.',
        art: drawn({
          archetype: 'tally',
          caption: 'one total per station',
          values: [4, 5, 8, 5, 1, 5],
          marks: [2],
          band: { from: 0, to: 5 },
          note: 'k = 2 seats',
        }),
        motifIds: WINDOW_DRILL_MOTIFS,
      },
      {
        id: 'window-drill-meter-cubbies',
        title: 'Seat Grid Meter',
        trigger: 'Carry the total; never re-sum',
        story:
          'When right lands on a new seat, the meter subtracts the seat exactly k behind. That index arithmetic is the leave step of the solution.',
        art: drawn({
          archetype: 'cubbies',
          caption: 'carry one total',
          values: [1, 3, 2, 6, -1, 2, 3],
          secondary: [1],
          secondaryLabels: ['window sum'],
          marks: [4, 5],
          band: { label: 'exit 6, enter 2 → 1' },
          note: 'best so far 8',
        }),
        motifIds: WINDOW_DRILL_MOTIFS,
      },
    ],
  },
  {
    problem: requireMemoryProblem('longest-substring'),
    eyebrow: 'Longest unique stretch',
    method: 'Elastic window · last-seen jumps the wall',
    accent: 'amber',
    requiredMotifIds: LONGEST_UNIQUE_MOTIFS,
    samples: [
      {
        id: 'longest-unique-wall-jump',
        title: 'Jumping Left Wall',
        trigger: 'Repeat inside? Jump left past it',
        story:
          'Accordion car grows with unique badges. A second “a” rings: left wall leaps to the seat just after the stamped last-a, seat 1. One stamp read replaces a seat-by-seat shrink — and a stamp left of the wall is ignored.',
        art: drawn({
          archetype: 'rail',
          caption: 'left wall jumps',
          values: [1, 2, 3, 1, 4, 5, 2],
          labels: ['a', 'b', 'c', 'a', 'd', 'e', 'b'],
          band: { from: 1, to: 3, label: 'jumped, still 3' },
          marks: [1, 2, 3],
          cursors: [
            { at: 1, label: 'left', tone: 'left' },
            { at: 3, label: 'right', tone: 'right', step: 1 },
          ],
          note: 'a seen at seat 0',
        }),
        motifIds: LONGEST_UNIQUE_MOTIFS,
      },
      {
        id: 'longest-unique-badge-tally',
        title: 'Badge Tally Board',
        trigger: 'Only badges aboard get ticks',
        story:
          'The tally board stores each badge → last seat. Expand right writes the board; a conflict reads it to place left. Map + two pointers = the algorithm.',
        art: drawn({
          archetype: 'tally',
          caption: 'ticks inside the car',
          values: [2, 1, 1],
          labels: ['a', 'b', 'c'],
          marks: [0],
          band: { from: 0, to: 2 },
          note: 'a twice inside',
        }),
        motifIds: [...LONGEST_UNIQUE_MOTIFS, 'frequency-ledger'],
      },
      {
        id: 'longest-unique-accordion',
        title: 'Accordion Stretch',
        trigger: 'Widest all-unique car wins',
        story:
          'While badges stay unique the accordion measures its stretch and keeps the longest. Length updates happen after every valid expand — maxLen = max(maxLen, right−left+1).',
        art: drawn({
          archetype: 'window',
          caption: 'longest unique car',
          values: [1, 2, 3, 1, 4, 5, 2],
          labels: ['a', 'b', 'c', 'a', 'd', 'e', 'b'],
          band: { from: 1, to: 5, label: 'stretched to 5' },
          marks: [1, 2, 3, 4, 5],
          cursors: [
            { at: 1, label: 'left', tone: 'left' },
            { at: 5, label: 'right', tone: 'right', step: 1 },
          ],
          note: 'no repeat inside',
        }),
        motifIds: LONGEST_UNIQUE_MOTIFS,
      },
    ],
  },
] as const satisfies readonly SceneBookEntry[];
