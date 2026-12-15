import type { SceneMotifId } from '../sceneMotifs';
import { drawn, requireMemoryProblem, type SceneBookEntry } from '../sceneBookTypes';

const EXCEPT_SELF_MOTIFS = [
  'prefix-sweep',
  'excluded-self',
  'suffix-sweep',
] as const satisfies readonly SceneMotifId[];

const MAX_PRODUCT_MOTIFS = [
  'twin-extremes',
  'sign-flip',
  'running-best',
] as const satisfies readonly SceneMotifId[];

/** The product-forge family: twin furnace goats, clay molds, and sign-flipping flames. */
export const FORGE_SCENE_ENTRIES = [
  {
    problem: requireMemoryProblem('prep-arrays-self-exclude-product'),
    eyebrow: 'No division allowed',
    method: 'Prefix + suffix passes · coat around the mold',
    accent: 'ice',
    requiredMotifIds: EXCEPT_SELF_MOTIFS,
    samples: [
      {
        id: 'except-self-east-belt',
        title: 'Eastbound Glaze Belt',
        trigger: 'Stamp the mold before feeding it',
        story:
          'East goat stamps each mold with glaze from crates already passed, leaves the mold’s own crate in the chute, then feeds that crate into the running prefix. Stamp-before-feed is the left-product loop.',
        art: drawn({
          archetype: 'sweep',
          returnSweep: 'suffix',
          caption: 'east belt stamps',
          // nums = [4,2,0,3,6]; crates 0 and 1 are already in the hopper, so prefix = 8.
          values: [4, 2, 0, 3, 6],
          marks: [0, 1],
          // Crate 2 waits in the chute: the mold is stamped before its own crate is swallowed.
          hollowMarks: [2],
          cursors: [{ at: 2, label: 'i', tone: 'write' }],
          note: 'stamp 8, then feed 0',
        }),
        motifIds: EXCEPT_SELF_MOTIFS,
      },
      {
        id: 'except-self-west-press',
        title: 'Westbound Ash Press',
        trigger: 'Press ash before the crate enters',
        story:
          'West goat walks right→left, pressing ash from the crates it has already passed (everything right of the mold) onto the same molds. After both belts, each mold holds product-except-self — two O(n) passes, O(1) extra.',
        art: drawn({
          archetype: 'rail',
          caption: 'west belt presses',
          // Molds after the east pass are [1,4,8,0,0]; ash 18 has just pressed mold 2 into 144.
          values: [1, 4, 144, 0, 0],
          marks: [2, 3, 4],
          band: { from: 0, to: 1, label: 'still glaze only' },
          cursors: [{ at: 2, label: 'j', tone: 'right' }],
          note: 'press 8 × 18 = 144',
        }),
        motifIds: EXCEPT_SELF_MOTIFS,
      },
      {
        id: 'except-self-zero-crate',
        title: 'Black Zero Crate',
        trigger: 'One zero, one living mold',
        story:
          'A black zero crate: every east glaze after it is 0 and every west ash before it is 0, so only the zero’s own mold escapes — 8 from its left × 18 from its right = 144. No division ever — zeros fall out of the two passes.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'crates above molds below',
          values: [4, 2, 0, 3, 6],
          secondary: [0, 0, 144, 0, 0],
          marks: [2],
          secondaryMarks: [2],
          cursors: [
            { at: 2, label: 'zero', tone: 'pivot' },
            { at: 2, label: 'only live', tone: 'write', lane: 'bottom', step: 0 },
          ],
          // The zero crate is the one value left out of its own mold's product.
          note: '4 × 2 × 3 × 6 = 144',
        }),
        motifIds: [...EXCEPT_SELF_MOTIFS, 'parallel-scan'],
      },
    ],
  },
  {
    problem: requireMemoryProblem('prep-arrays-max-product-of-subarray'),
    eyebrow: 'Negatives flip roles',
    method: 'Twin min/max flames · carry both forward',
    accent: 'amber',
    requiredMotifIds: MAX_PRODUCT_MOTIFS,
    samples: [
      {
        id: 'max-product-twin-flames',
        title: 'Twin Flame Furnace',
        trigger: 'Carry both flames, not just the max',
        story:
          'Blue min-flame and red max-flame burn together. A negative spark multiplies both — yesterday’s deepest min can become today’s hottest max. Carrying both flames is mandatory; max alone is wrong.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'twin flames swap',
          values: [2, 6, -2, 4, 48, 240],
          secondary: [2, 3, -12, -48, -4, -20],
          marks: [4],
          secondaryMarks: [3],
          cursors: [
            { at: 4, label: 'max', tone: 'pivot' },
            { at: 3, label: 'min', tone: 'right', step: 0, lane: 'bottom' },
          ],
          // nums = [2,3,-2,4,-1,5]; at index 4 the -1 turns min -48 into max 48.
          note: 'min -48 × -1 = 48',
        }),
        motifIds: MAX_PRODUCT_MOTIFS,
      },
      {
        id: 'max-product-fresh-run',
        title: 'Fresh Run After Zero',
        trigger: 'Zero snuffs both flames',
        story:
          'Zero snuffs both flames to 0. The next bars restart through the “value alone” candidate: -3 opens a fresh run in the min flame, and -4 flips it to 12 without touching the zero.',
        art: drawn({
          archetype: 'rail',
          caption: 'restart past the zero',
          // nums = [-2,0,-3,-4]: best is -2 alone, the zero resets, then -3 × -4 wins with 12.
          values: [-2, 0, -3, -4],
          marks: [1],
          hollowMarks: [1],
          band: { from: 2, to: 3, label: 'fresh run 12' },
          cursors: [
            { at: 0, label: 'alone -2', tone: 'read', step: 0 },
            { at: 1, label: 'zero', tone: 'pivot' },
          ],
          note: 'min = max = 0',
        }),
        motifIds: MAX_PRODUCT_MOTIFS,
      },
      {
        id: 'max-product-furnace-skyline',
        title: 'Furnace Skyline',
        trigger: 'Two negatives make a blaze',
        story:
          'Two negative sparks, -2 and -1, cancel, so the whole row 2·3·(-2)·4·(-1)·5 = 240 is the blaze. The min flame carries -48 until the second spark flips it to 48.',
        art: drawn({
          archetype: 'skyline',
          bandFit: 'enclose',
          caption: 'two sparks cancel',
          values: [2, 3, 2, 4, 1, 5],
          labels: ['2', '3', '-2', '4', '-1', '5'],
          marks: [2, 4],
          band: { from: 0, to: 5, label: 'best 240' },
          // Both sparks are flips, not extrema: at index 2 the pair is (max -2, min -12).
          cursors: [
            { at: 2, label: 'flip', tone: 'pivot' },
            { at: 4, label: 'flip', tone: 'pivot' },
          ],
          note: 'even negatives win',
        }),
        motifIds: MAX_PRODUCT_MOTIFS,
      },
    ],
  },
] as const satisfies readonly SceneBookEntry[];
