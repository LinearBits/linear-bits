import type { SceneMotifId } from '../sceneMotifs';
import { drawn, requireMemoryProblem, type SceneBookEntry } from '../sceneBookTypes';

const STOCK_MOTIFS = [
  'cheapest-so-far',
  'running-best',
  'greedy-single-state',
] as const satisfies readonly SceneMotifId[];

const JUMP_MOTIFS = [
  'reach-frontier',
  'running-best',
  'greedy-single-state',
] as const satisfies readonly SceneMotifId[];

const MAJORITY_MOTIFS = [
  'cancel-pairs',
  'survivor-count',
  'greedy-single-state',
] as const satisfies readonly SceneMotifId[];

/**
 * No `greedy-single-state` here: the scheduler carries a whole frequency table
 * plus fmax and the tie count, so nothing about it is one carried number.
 */
const SCHEDULER_MOTIFS = [
  'frequency-ledger',
  'busiest-anchor',
  'cooldown-frame',
] as const satisfies readonly SceneMotifId[];

/** Greedy Station: a small carried state — one number, or a tally — decides the whole answer. */
export const GREEDY_SCENE_ENTRIES = [
  {
    problem: requireMemoryProblem('prep-arrays-max-profit-selling-stocks'),
    eyebrow: 'One buy, one sell',
    method: 'Running min + best · one pass',
    accent: 'ice',
    requiredMotifIds: STOCK_MOTIFS,
    samples: [
      {
        id: 'stock-board-ticker',
        title: 'Price Board Watch',
        trigger: 'Cheapest past, best spread',
        story:
          'Traveler holds one cheapest stub (minPrice). Each new board price replaces the stub if it is cheaper, then selling today (price − stub) brightens the best lantern if it wins. A same-day stub sells for 0, so the order of the two checks never changes best.',
        art: drawn({
          archetype: 'skyline',
          caption: 'cheapest past',
          values: [7, 1, 5, 3, 6, 4],
          cursors: [
            { at: 1, label: 'min', tone: 'pivot' },
            { at: 4, label: 'today', tone: 'read' },
          ],
          marks: [1, 4],
          note: 'best 6 - 1 = 5',
        }),
        motifIds: STOCK_MOTIFS,
      },
      {
        id: 'stock-cheapest-stub',
        title: 'Falling Price Stubs',
        trigger: 'Cheaper every day? Zero profit',
        story:
          'Stubs only get cheaper over time, and each sale is priced against a stub bought that day or earlier, never a later one. On a falling board every day’s stub is today’s price, so each sale nets 0 and best stays 0.',
        art: drawn({
          archetype: 'rail',
          caption: 'stub swaps every day',
          values: [7, 6, 4, 3, 1],
          cursors: [
            { at: 0, label: 'stub', tone: 'pivot' },
            { at: 1, label: 'cheaper', tone: 'read' },
          ],
          marks: [1],
          note: 'best stays 0',
        }),
        motifIds: STOCK_MOTIFS,
      },
      {
        id: 'stock-spread-frame',
        title: 'Buy-Sell Frame',
        trigger: 'Sell today minus cheapest earlier',
        story:
          'The frame shows buy seat and sell seat of the best spread so far. The code never stores those seats — only best (beside the running minPrice); the frame is that number made visible.',
        art: drawn({
          archetype: 'window',
          motion: 'static',
          caption: 'one buy one sell',
          values: [7, 1, 5, 3, 6, 4],
          band: { from: 1, to: 4, label: 'buy 1 → sell 6' },
          cursors: [{ at: 0, label: 'no sell', tone: 'pivot' }],
          marks: [1, 4],
          note: 'best 5 not 6',
        }),
        motifIds: STOCK_MOTIFS,
      },
    ],
  },
  {
    problem: requireMemoryProblem('prep-arrays-jump-game'),
    eyebrow: 'Reachability in one pass',
    method: 'Farthest reach · extend while standing',
    accent: 'amber',
    requiredMotifIds: JUMP_MOTIFS,
    samples: [
      {
        id: 'jump-frontier-stripe',
        title: 'Frontier Stripe',
        trigger: 'Stand here, extend the frontier',
        story:
          'Painter stands on reachable tiles and stretches the bright stripe to i + nums[i]. Stepping past the stripe is illegal — the loop guard i ≤ reach is the solution.',
        art: drawn({
          archetype: 'rail',
          caption: 'painted reachable stripe',
          values: [2, 3, 1, 1, 4],
          band: { from: 0, to: 2, label: 'reach 2' },
          cursors: [{ at: 0, label: 'here', tone: 'read' }],
          marks: [0, 1, 2],
          note: 'reach = 0 + 2',
        }),
        motifIds: JUMP_MOTIFS,
      },
      {
        id: 'jump-reach-arcs',
        title: 'Reach Arcs',
        trigger: 'Furthest reach is the only state',
        story:
          'Each tile throws a reach arc. Only the longest landing seen so far is kept. One integer, updated with max — that is the entire state.',
        art: drawn({
          archetype: 'skyline',
          caption: 'reach arcs extend',
          values: [2, 3, 1, 1, 4],
          cursors: [
            { at: 1, label: 'stand', tone: 'read' },
            { at: 4, label: 'land', tone: 'pivot' },
          ],
          marks: [1, 4],
          note: '1 + 3 beats 2',
        }),
        motifIds: [...JUMP_MOTIFS, 'read-scout'],
      },
      {
        id: 'jump-zero-stall',
        title: 'Zero Tile Stall',
        trigger: 'Zero at the frontier blocks you',
        story:
          'A zero tile underfoot with the stripe ending here: no arc extends past. When the scan cannot advance, return false — failure mode of the algorithm.',
        art: drawn({
          archetype: 'window',
          motion: 'static',
          caption: 'frontier stops here',
          values: [3, 2, 1, 0, 4],
          band: { from: 0, to: 3, label: 'frontier = 3' },
          cursors: [
            { at: 3, label: 'stall', tone: 'pivot' },
            { at: 4, label: 'goal', tone: 'right', step: 0 },
          ],
          marks: [3],
          note: 'index 4 unreachable',
        }),
        motifIds: JUMP_MOTIFS,
      },
    ],
  },
  {
    problem: requireMemoryProblem('prep-arrays-find-majority-element'),
    eyebrow: 'More than half',
    method: 'Candidate + count · cancel opposites',
    accent: 'ice',
    requiredMotifIds: MAJORITY_MOTIFS,
    samples: [
      {
        id: 'majority-cancelling-scale',
        title: 'Canceling Scale',
        trigger: 'Opposites cancel; majority survives',
        story:
          'No full tally board. Each opposing voter pulls one supporter off the scale. When the scale hits zero, the next voter becomes the new candidate. Boyer–Moore is that cancellation.',
        art: drawn({
          archetype: 'scale',
          caption: 'candidate outlasts rest',
          values: [3, 2],
          band: { label: 'each pair walks out' },
          note: 'count 3 - 2 = 1',
        }),
        motifIds: MAJORITY_MOTIFS,
      },
      {
        id: 'majority-ballot-belt',
        title: 'Ballot Belt',
        trigger: 'Count zero? Crown the next ballot',
        story:
          'Belt feeds ballots one by one. Same as candidate → count up; different → count down; zero → adopt. One pass, two variables.',
        art: drawn({
          archetype: 'rail',
          caption: 'count hits zero',
          values: [2, 2, 1, 1, 2, 3, 2],
          cursors: [
            { at: 3, label: 'c=0', tone: 'read' },
            { at: 4, label: 'crown', tone: 'write' },
          ],
          marks: [0, 1, 2, 3],
          note: 'new cand = 2',
        }),
        motifIds: [...MAJORITY_MOTIFS, 'read-scout'],
      },
      {
        id: 'majority-voter-loop',
        title: 'Voter Loop',
        trigger: 'More than half cannot be cancelled',
        story:
          'Because a true majority outnumbers all others combined, it cannot be fully canceled. The final candidate is the answer when that guarantee holds.',
        art: drawn({
          archetype: 'ring',
          caption: 'the survivor is the majority',
          values: [2, 1, 2, 1, 2],
          band: { from: 0, to: 1 },
          cursors: [{ at: 4, label: 'cand 2', tone: 'pivot' }],
          marks: [0, 2, 4],
          note: '3 of 5 > half',
        }),
        motifIds: MAJORITY_MOTIFS,
      },
    ],
  },
  {
    problem: requireMemoryProblem('prep-arrays-task-scheduler'),
    eyebrow: 'Cooldown between repeats',
    method: 'Frequency counts · build the busiest frame',
    accent: 'amber',
    requiredMotifIds: SCHEDULER_MOTIFS,
    samples: [
      {
        id: 'scheduler-tally-board',
        title: 'Tally Board Trains',
        trigger: 'Busiest task builds the frame',
        story:
          'Tally board counts every train type. The busiest count fmax draws the cooling slots: (fmax−1) full rows of width (cooldown+1). The board is the frequency map.',
        art: drawn({
          archetype: 'tally',
          caption: 'busiest builds the frame',
          values: [3, 3, 1],
          labels: ['A', 'B', 'C'],
          band: { from: 0, to: 1 },
          marks: [0, 1],
          note: 'fmax 3 · tied 2',
        }),
        motifIds: SCHEDULER_MOTIFS,
      },
      {
        id: 'scheduler-cooldown-timeline',
        title: 'Cooldown Timeline',
        trigger: 'Space the busiest, fill the gaps',
        story:
          'Hottest task A needs gaps between repeats. Timeline paints A _ _ A _ _ A… — that skeleton length is (fmax−1)×(cooldown+1) before seating the final A’s row.',
        art: drawn({
          archetype: 'rail',
          caption: 'space the busiest train',
          // Values are task identities (A=1, B=2, C=3, 0=idle), not counts; `labels` names them.
          values: [1, 2, 3, 1, 2, 0, 1, 2],
          labels: ['A', 'B', 'C', 'A', 'B', '–', 'A', 'B'],
          band: { from: 0, to: 2, label: 'one row = n+1' },
          cursors: [{ at: 6, label: 'last A', tone: 'pivot' }],
          marks: [0, 3, 6],
          hollowMarks: [5],
          note: '(3-1)x3 + 2 = 8',
        }),
        motifIds: SCHEDULER_MOTIFS,
      },
      {
        id: 'scheduler-count-cubbies',
        title: 'Every Cubby Filled',
        trigger: 'No idle left? Count the tasks',
        story:
          'If other tasks fill every idle cubby, the answer is just the task count. Otherwise it is the skeleton (fmax−1)×(cooldown+1) plus the tied leaders on the last row. Return max(task count, that frame).',
        art: drawn({
          archetype: 'cubbies',
          caption: 'others fill every slot',
          // Values are task identities (A=1, B=2, C=3, D=4), not counts; `labels` names them.
          values: [1, 2, 3, 1, 2, 4, 1, 2, 3, 4],
          labels: ['A', 'B', 'C', 'A', 'B', 'D', 'A', 'B', 'C', 'D'],
          secondary: [10],
          secondaryLabels: ['task count'],
          band: { label: 'frame 8 < 10 tasks' },
          marks: [0, 3, 6],
          note: 'answer = 10',
        }),
        motifIds: SCHEDULER_MOTIFS,
      },
    ],
  },
] as const satisfies readonly SceneBookEntry[];
