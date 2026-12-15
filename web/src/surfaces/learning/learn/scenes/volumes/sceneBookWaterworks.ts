import type { SceneMotifId } from '../sceneMotifs';
import { drawn, requireMemoryProblem, type SceneBookEntry } from '../sceneBookTypes';

const CONTAINER_MOTIFS = [
  'pointer-penguins',
  'limiting-wall',
  'width-shrinks',
  'running-best',
] as const satisfies readonly SceneMotifId[];

const RAIN_MOTIFS = [
  'pointer-penguins',
  'trusted-max',
  'limiting-wall',
  'basin-fill',
] as const satisfies readonly SceneMotifId[];

const HISTOGRAM_MOTIFS = [
  'monotonic-stack',
  'pop-closes',
  'span-width',
  'running-best',
] as const satisfies readonly SceneMotifId[];

/** Waterworks wing: canal walls, trusted levees, and the skyline permit stack. */
export const WATERWORKS_SCENE_ENTRIES = [
  {
    problem: requireMemoryProblem('prep-arrays-trap-most-water'),
    eyebrow: 'Two ends, shrinking width',
    method: 'Two pointers · move the shorter wall',
    accent: 'ice',
    requiredMotifIds: CONTAINER_MOTIFS,
    samples: [
      {
        id: 'container-widest-canal',
        title: 'Widest Canal First',
        trigger: 'Start at the widest pair',
        story:
          'Penguins hold outermost walls. Water height is the shorter wall; width is the span. Record that area first — the algorithm always starts at maximum width.',
        art: drawn({
          archetype: 'skyline',
          caption: 'widest pair first',
          values: [1, 8, 6, 2, 5, 4, 8, 3, 7],
          cursors: [
            { at: 0, label: 'left', tone: 'left' },
            { at: 8, label: 'right', tone: 'right', step: 0 },
          ],
          marks: [0],
          band: { from: 0, to: 8, label: '8 wide × 1 deep' },
          note: 'area 8 only',
        }),
        motifIds: CONTAINER_MOTIFS,
      },
      {
        id: 'container-record-basin',
        title: 'Record Canal Pair',
        trigger: 'Record, then move only the shorter wall',
        story:
          'After chalking the area, only the shorter penguin steps inward — seeking a taller wall worth the lost width. Moving the taller side is useless; that choice is the proof behind the solution.',
        art: drawn({
          archetype: 'skyline',
          caption: 'record the area',
          values: [1, 8, 6, 2, 5, 4, 8, 3, 7],
          cursors: [
            { at: 1, label: 'left', tone: 'left', step: 0 },
            { at: 8, label: 'right', tone: 'right' },
          ],
          marks: [8],
          band: { from: 1, to: 8, label: '7 deep × 7 wide' },
          note: 'best area 49',
        }),
        motifIds: CONTAINER_MOTIFS,
      },
      {
        id: 'container-equal-walls-tie',
        title: 'Equal Walls, Either Steps',
        trigger: 'Tie? Move either wall',
        story:
          'Equal walls: either penguin may step. Area used min of equals; advancing either side is correct. Loop until pointers meet.',
        art: drawn({
          archetype: 'rail',
          caption: 'equal walls, either steps',
          values: [1, 8, 6, 2, 5, 4, 8, 3, 7],
          cursors: [
            { at: 1, label: 'left', tone: 'left' },
            { at: 6, label: 'right', tone: 'right' },
          ],
          marks: [1, 6],
          band: { from: 1, to: 6, label: 'width 5 × 8' },
          note: 'tie · 40 < 49',
        }),
        motifIds: CONTAINER_MOTIFS,
      },
    ],
  },
  {
    problem: requireMemoryProblem('prep-arrays-trap-rain-water'),
    eyebrow: 'Both ends, running maxima',
    method: 'Two pointers + running maxima · settle lower',
    accent: 'amber',
    requiredMotifIds: RAIN_MOTIFS,
    samples: [
      {
        id: 'rainwater-trusted-levee',
        title: 'The Lower Levee Decides',
        trigger: 'Lower max settles its side',
        story:
          'Left levee 4, right levee 6 → the left side is lower, so bars 1–3 fill to 4 (3 + 1 + 2 units): the far levee sets the level, not the neighbouring 3. Process that side, raise leftMax at the 5, step in. Lower-max-decides is the two-pointer rain solution.',
        art: drawn({
          archetype: 'skyline',
          caption: 'lower levee settles',
          values: [4, 1, 3, 2, 5, 2, 6],
          cursors: [
            { at: 4, label: 'left', tone: 'left' },
            { at: 6, label: 'right', tone: 'right', step: 0 },
          ],
          marks: [0, 2],
          water: { from: 1, to: 3, level: 4 },
          note: 'far levee, not neighbors',
        }),
        motifIds: RAIN_MOTIFS,
      },
      {
        id: 'rainwater-water-ledger',
        title: 'Water Ledger Lanes',
        trigger: 'Depth = trusted max − bar height',
        story:
          'Each settled bar adds a ledger mark of trapped units. Total rain is the sum of those marks — one O(n) walk, no prefills of two arrays required.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'water ledger',
          values: [4, 1, 3, 2, 5, 2, 6],
          secondary: [0, 3, 1, 2, 0, 3, 0],
          secondaryLabels: ['·', '3', '1', '2', '·', '3', '·'],
          cursors: [
            { at: 0, label: 'levee 4', tone: 'left' },
            { at: 6, label: 'levee 6', tone: 'right' },
          ],
          marks: [1, 2, 3, 5],
          secondaryMarks: [1, 2, 3, 5],
          note: 'trapped 9 in all',
        }),
        motifIds: RAIN_MOTIFS,
      },
      {
        id: 'rainwater-dry-staircase',
        title: 'Dry Rising Staircase',
        trigger: 'Monotonic heights trap nothing',
        story:
          'A rising staircase keeps raising leftMax, so every step takes the new-taller-wall branch and adds 0. Water only appears when a bar sits below its side’s trusted max.',
        art: drawn({
          archetype: 'skyline',
          caption: 'rising steps stay dry',
          values: [1, 2, 3, 5, 6],
          cursors: [
            { at: 2, label: 'left', tone: 'left' },
            { at: 4, label: 'right', tone: 'right', step: 0 },
          ],
          marks: [2],
          note: 'trapped 0',
        }),
        motifIds: RAIN_MOTIFS,
      },
    ],
  },
  {
    problem: requireMemoryProblem('prep-arrays-max-rectangle-in-histogram'),
    eyebrow: 'Nearest smaller boundaries',
    method: 'Monotonic stack · pop to close spans',
    accent: 'ice',
    requiredMotifIds: HISTOGRAM_MOTIFS,
    samples: [
      {
        id: 'histogram-permit-stack',
        title: 'Skyline Permit Stack',
        trigger: 'Shorter bar? Pop the taller permits',
        story:
          'Increasing skyline keeps permits on a stack. A shorter building revokes taller permits: width = right − left − 1, area = height × width. That pop-settle is the monotonic-stack solution.',
        art: drawn({
          archetype: 'stack',
          caption: 'shorter closes taller',
          values: [2, 1, 5, 5, 2, 3],
          secondary: [1, 5, 5],
          secondaryLabels: ['permits'],
          cursors: [{ at: 4, label: 'h=2', tone: 'pivot' }],
          marks: [2, 3],
          note: "tie? push, don't pop",
        }),
        motifIds: HISTOGRAM_MOTIFS,
      },
      {
        id: 'histogram-measured-span',
        title: 'The Second Pop Measures Wider',
        trigger: 'Width spans both smaller neighbors',
        story:
          'Pop the first 5 and the new top is its twin 5, so that span is only 1 wide. The second pop reaches the true left boundary, bar 1, and measures 2 × 5 = 10. Boundaries come from the stack, not from a second array.',
        art: drawn({
          archetype: 'skyline',
          caption: 'measure the span',
          values: [2, 1, 5, 5, 2, 3],
          cursors: [
            { at: 1, label: 'left<', tone: 'left' },
            { at: 4, label: 'right<', tone: 'right' },
          ],
          marks: [2, 3],
          band: { from: 2, to: 3, label: 'width 2 × 5' },
          note: 'best area 10',
        }),
        motifIds: HISTOGRAM_MOTIFS,
      },
      {
        id: 'histogram-sentinel-flush',
        title: 'Sentinel Zero Flush',
        trigger: 'Sentinel zero flushes the stack',
        story:
          'A final height-0 sentinel arrives and flushes the stack so every bar gets a right boundary. Without the sentinel, the last ascending run would never settle.',
        art: drawn({
          archetype: 'rail',
          caption: 'sentinel flush',
          values: [2, 1, 5, 5, 2, 3, 0],
          cursors: [{ at: 6, label: 'zero', tone: 'pivot' }],
          marks: [4],
          band: { from: 2, to: 5, label: '4 wide × 2' },
          note: 'best stays 10',
        }),
        motifIds: HISTOGRAM_MOTIFS,
      },
    ],
  },
] as const satisfies readonly SceneBookEntry[];
