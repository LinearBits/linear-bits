import type { SceneMotifId } from '../sceneMotifs';
import { requireStringProblemB } from '../problems/sceneStringProblemsB';
import { drawn, type SceneBookEntry } from '../sceneBookTypes';

const REVERSE_WORDS_TOKENS_MOTIFS = [
  'blank-token-filter',
  'reverse-scan',
  'rebuilt-output',
] as const satisfies readonly SceneMotifId[];

const ROTATE_STRING_MOTIFS = [
  'wrap-seam',
  'fixed-window',
  'length-gate',
] as const satisfies readonly SceneMotifId[];

const SHORTEST_WAY_MOTIFS = [
  'parallel-scan',
  'shared-cursor',
  'no-progress-guard',
] as const satisfies readonly SceneMotifId[];

const SWAP_LR_MOTIFS = [
  'parallel-scan',
  'skipped-noise',
  'one-way-drift',
] as const satisfies readonly SceneMotifId[];

const SWAP_EVEN_ODD_MOTIFS = [
  'adjacent-swap',
  'fixed-stride',
  'walk-ends-at-null',
] as const satisfies readonly SceneMotifId[];

export const STRING_SCENE_ENTRIES_PARSING2_PART_2 = [
  {
    problem: requireStringProblemB('prep-strings-reverse-words-in-a-string'),
    eyebrow: 'Tokens, not characters',
    method: 'Token list · drop blanks, join backwards',
    accent: 'ice',
    requiredMotifIds: REVERSE_WORDS_TOKENS_MOTIFS,
    samples: [
      {
        id: 'reverse-words-in-a-string-blanks-dropped',
        title: 'Blanks Dropped',
        trigger: 'Every empty token is filtered out',
        story:
          'Each split piece is tested before it is filed, so an empty piece never joins the token list, and the three survivors are what the right-to-left walk will append to a fresh buffer.',
        art: drawn({
          archetype: 'rail',
          caption: 'blanks fall out',
          // " the  sky is " splits into the, sky, is once the empty pieces are refused.
          values: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13],
          labels: ['␣', 't', 'h', 'e', '␣', '␣', 's', 'k', 'y', '␣', 'i', 's', '␣'],
          marks: [1, 2, 3, 6, 7, 8, 10, 11],
          hollowMarks: [0, 4, 5, 9, 12],
          band: { from: 1, to: 11, label: 'three tokens, all blanks dropped' },
          note: '13 chars, 3 tokens',
        }),
        motifIds: REVERSE_WORDS_TOKENS_MOTIFS,
      },
      {
        id: 'reverse-words-in-a-string-token-shelf',
        title: 'Token Shelf',
        trigger: 'The list carries no spacing',
        story:
          'Filed in order once the empty pieces are refused, the three tokens keep no memory of spacing, so walking the shelf right to left appends is, then sky, then the onto a fresh buffer.',
        art: drawn({
          archetype: 'cubbies',
          caption: 'the token shelf',
          values: [1, 2, 3],
          labels: ['the', 'sky', 'is'],
          secondary: [3],
          secondaryLabels: ['tokens kept'],
          marks: [0, 1, 2],
          focus: 2,
          band: { label: 'read the shelf back to front' },
          note: 'no spaces stored',
        }),
        motifIds: REVERSE_WORDS_TOKENS_MOTIFS,
      },
      {
        id: 'reverse-words-in-a-string-single-space',
        title: 'Single Space',
        trigger: 'Join with exactly one space',
        story:
          'The right-to-left walk appends is, sky and the to the fresh buffer with one space between neighbours and none at either end, so the empty pieces the filter refused to file never reach the answer.',
        art: drawn({
          archetype: 'window',
          caption: 'one space between tokens',
          values: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
          labels: ['i', 's', '␣', 's', 'k', 'y', '␣', 't', 'h', 'e'],
          marks: [2, 6],
          motion: 'static',
          band: { from: 0, to: 9, label: 'the joined answer' },
          note: 'spacing normalized',
        }),
        motifIds: REVERSE_WORDS_TOKENS_MOTIFS,
      },
    ],
  },
  {
    problem: requireStringProblemB('prep-strings-rotate-string'),
    eyebrow: 'Every rotation hides inside',
    method: 'Doubled string · one length-n window',
    accent: 'amber',
    requiredMotifIds: ROTATE_STRING_MOTIFS,
    samples: [
      {
        id: 'rotate-string-seam-moves',
        title: 'Seam Moves',
        trigger: 'A rotation only moves the seam',
        story:
          'Reading abcde around from c puts the seam between b and c, and because both strings weigh the same five characters, that fixed frame of five taken off the ring spells cdeab exactly.',
        art: drawn({
          archetype: 'ring',
          caption: 'the seam is the rotation',
          values: [1, 2, 3, 4, 5],
          labels: ['a', 'b', 'c', 'd', 'e'],
          marks: [2],
          cursors: [{ at: 2, label: 'seam', tone: 'pivot' }],
          band: { from: 2, to: 1, label: 'read from c, wrap to b' },
          note: 'goal cdeab',
        }),
        motifIds: ROTATE_STRING_MOTIFS,
      },
      {
        id: 'rotate-string-window-on-double',
        title: 'Window On Double',
        trigger: 'Slide a length-n frame over s + s',
        story:
          'Doubling abcde lays every seam out flat, so a frame of exactly five — the length the two strings had to share before any search began — slides right until its characters match cdeab one for one, here landing at index two.',
        art: drawn({
          archetype: 'window',
          caption: 'a frame of exactly five',
          values: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
          labels: ['a', 'b', 'c', 'd', 'e', 'a', 'b', 'c', 'd', 'e'],
          marks: [2, 3, 4, 5, 6],
          motion: 'slide',
          cursors: [{ at: 2, label: 'match at 2', tone: 'left' }],
          band: { from: 2, to: 6, label: 'cdeab sits here' },
          note: 'rotation: true',
        }),
        motifIds: ROTATE_STRING_MOTIFS,
      },
      {
        id: 'rotate-string-length-gate',
        title: 'Length Gate',
        trigger: 'Substring alone is not enough',
        story:
          'Different lengths reject before any search begins: the seam argument only holds when both strings weigh the same, and ab sits inside abcabc without ever filling a three-letter frame.',
        art: drawn({
          archetype: 'scale',
          caption: 'equal lengths first',
          values: [3, 2],
          labels: ['s = abc', 'goal = ab'],
          band: { label: 'unequal lengths reject at once' },
          note: 'false',
        }),
        motifIds: ROTATE_STRING_MOTIFS,
      },
    ],
  },
  {
    problem: requireStringProblemB('prep-strings-shortest-way-to-form-string'),
    eyebrow: 'One pass per copy',
    method: 'Two cursors · one sweep of source per copy',
    accent: 'ice',
    requiredMotifIds: SHORTEST_WAY_MOTIFS,
    samples: [
      {
        id: 'shortest-way-one-pass',
        title: 'One Pass',
        trigger: 'Each copy is one sweep of source',
        story:
          'Twin lanes walk source and target together, and the one shared cursor over target advances only on a match, so a full sweep of source covers abc for a single copy — and because that sweep advanced something, nothing halts the loop.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'source over target',
          // source "abc", target "abcbc": lap one covers target[0..2].
          values: [1, 2, 3],
          labels: ['a', 'b', 'c'],
          secondary: [1, 2, 3, 4, 5],
          secondaryLabels: ['a', 'b', 'c', 'b', 'c'],
          marks: [0, 1, 2],
          secondaryMarks: [0, 1, 2],
          cursors: [
            { at: 2, label: 'i ends', tone: 'left' },
            { at: 3, label: 'j = 3', tone: 'left', lane: 'bottom' },
          ],
          band: { from: 0, to: 2 },
          note: 'copies: 1',
        }),
        motifIds: SHORTEST_WAY_MOTIFS,
      },
      {
        id: 'shortest-way-second-copy',
        title: 'Second Copy',
        trigger: 'Resume target where it stopped',
        story:
          'The one shared cursor over target resumes at index three while the source lane restarts at its own beginning, and this second sweep finishes bc, so two copies answer before the no-progress guard is ever needed.',
        art: drawn({
          archetype: 'rail',
          caption: 'the second sweep',
          values: [1, 2, 3, 4, 5],
          labels: ['a', 'b', 'c', 'b', 'c'],
          marks: [3, 4],
          cursors: [{ at: 3, label: 'j resumes', tone: 'read' }],
          band: { from: 0, to: 2, label: 'covered by the first sweep' },
          note: 'copies: 2',
        }),
        motifIds: SHORTEST_WAY_MOTIFS,
      },
      {
        id: 'shortest-way-no-progress',
        title: 'No Progress',
        trigger: 'A whole pass moved nothing',
        story:
          'When target wants d, the source lane sweeps its whole length while the shared cursor never moves, so a pass that advanced nothing ends the loop and the answer is minus one.',
        art: drawn({
          archetype: 'window',
          caption: 'a pass that moved nothing',
          values: [1, 2, 3],
          labels: ['a', 'b', 'c'],
          motion: 'static',
          cursors: [{ at: 2, label: 'd never appears', tone: 'pivot' }],
          band: { from: 0, to: 2, label: 'one full sweep of source' },
          note: 'return −1',
        }),
        motifIds: SHORTEST_WAY_MOTIFS,
      },
    ],
  },
  {
    problem: requireStringProblemB('prep-strings-swap-adjacent-in-lr-string'),
    eyebrow: 'Blanks let letters drift',
    method: 'Two cursors · skip X, then compare drift',
    accent: 'amber',
    requiredMotifIds: SWAP_LR_MOTIFS,
    samples: [
      {
        id: 'swap-lr-strip-blanks',
        title: 'Strip Blanks',
        trigger: 'Delete the Xs and compare',
        story:
          'Twin lanes walk both strings at once, each stepping over its own blanks without ever comparing them, and the letters they land on must agree in order, since a letter may only move in its own direction and L never crosses R.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'blanks skipped on both sides',
          // start "XLXR" → target "LXXR": L slides 1 → 0, R stays at 3.
          values: [1, 2, 3, 4],
          labels: ['X', 'L', 'X', 'R'],
          secondary: [1, 2, 3, 4],
          secondaryLabels: ['L', 'X', 'X', 'R'],
          marks: [1, 3],
          secondaryMarks: [0, 3],
          cursors: [
            { at: 1, label: 'i', tone: 'left' },
            { at: 0, label: 'j', tone: 'left', lane: 'bottom' },
          ],
          note: 'L then R, both sides',
        }),
        motifIds: SWAP_LR_MOTIFS,
      },
      {
        id: 'swap-lr-drift-directions',
        title: 'Drift Directions',
        trigger: 'L may fall back, R may run on',
        story:
          'Walking both strings with the blanks stepped over uncompared, the twin lanes weigh positions as well as letters: an L is legal only if it stayed put or drifted left, an R only if it stayed put or drifted right, and neither may move against its own direction.',
        art: drawn({
          archetype: 'rail',
          caption: 'each letter drifts one way',
          values: [1, 2, 3, 4],
          labels: ['X', 'L', 'X', 'R'],
          marks: [1, 3],
          cursors: [
            { at: 1, label: 'L falls back', tone: 'right' },
            { at: 3, label: 'R runs on', tone: 'left' },
          ],
          band: { from: 1, to: 3, label: 'i ≥ j for L, i ≤ j for R' },
          note: 'legal',
        }),
        motifIds: SWAP_LR_MOTIFS,
      },
      {
        id: 'swap-lr-wrong-way',
        title: 'Wrong Way',
        trigger: 'Same letters, illegal direction',
        story:
          'Both strings still show L then R once the blanks are stepped over uncompared, yet the twin lanes put R at three in start and two in target — a rightward letter asked to move against its own direction.',
        art: drawn({
          archetype: 'interval',
          caption: 'the wrong direction',
          // target "LXRX" against start "XLXR": R would have to move from 3 back to 2.
          values: [1, 2, 3, 4],
          labels: ['L', 'X', 'R', 'X'],
          marks: [0, 2],
          cursors: [{ at: 2, label: 'j = 2 < i = 3', tone: 'pivot' }],
          band: { from: 2, to: 3, label: 'R would have to walk back' },
          note: 'reject',
        }),
        motifIds: SWAP_LR_MOTIFS,
      },
    ],
  },
  {
    problem: requireStringProblemB('prep-strings-swap-even-odd'),
    eyebrow: 'Pairs, not neighbors',
    method: 'Even cursor · swap the pair, step two',
    accent: 'ice',
    requiredMotifIds: SWAP_EVEN_ODD_MOTIFS,
    samples: [
      {
        id: 'swap-even-odd-land-and-trade',
        title: 'Land And Trade',
        trigger: 'Swap the pair you land on',
        story:
          'Landing only on even positions, the cursor trades that character with the neighbor ahead of it and strides two, so abcd becomes badc, stopping when no neighbor is left.',
        art: drawn({
          archetype: 'window',
          caption: 'the pair you land on',
          values: [1, 2, 3, 4],
          labels: ['a', 'b', 'c', 'd'],
          marks: [0, 1],
          motion: 'slide',
          cursors: [
            { at: 0, label: 'i = 0', tone: 'left' },
            { at: 2, label: 'i = 2', tone: 'read' },
          ],
          band: { from: 0, to: 1, label: 'swap, then jump two' },
          note: 'abcd → badc',
        }),
        motifIds: SWAP_EVEN_ODD_MOTIFS,
      },
      {
        id: 'swap-even-odd-stride-of-one',
        title: 'Stride Of One',
        trigger: 'Stride one rotates the string',
        story:
          'Advancing by one instead of striding two makes every neighbor trade carry the a one step further, so abcd rotates into bcda before the walk halts with nothing ahead.',
        art: drawn({
          archetype: 'ring',
          caption: 'stride one rotates',
          values: [1, 2, 3, 4],
          labels: ['a', 'b', 'c', 'd'],
          marks: [0, 1, 2, 3],
          cursors: [{ at: 0, label: 'a slides on', tone: 'pivot' }],
          band: { from: 0, to: 3, label: 'a is carried to the end' },
          note: 'bcda, not badc',
        }),
        motifIds: SWAP_EVEN_ODD_MOTIFS,
      },
      {
        id: 'swap-even-odd-odd-tail',
        title: 'Odd Tail',
        trigger: 'Odd length leaves one behind',
        story:
          'Nine characters give four neighbor trades at a stride of two, and the final m has nothing ahead of it to pair with, so the guard ends the walk leaving it untouched.',
        art: drawn({
          archetype: 'rail',
          caption: 'the odd one stands',
          // "algorithm" becomes "laogirhtm": four pairs swapped, the ninth untouched.
          values: [1, 2, 3, 4, 5, 6, 7, 8, 9],
          labels: ['l', 'a', 'o', 'g', 'i', 'r', 'h', 't', 'm'],
          marks: [0, 1, 2, 3, 4, 5, 6, 7],
          hollowMarks: [8],
          cursors: [{ at: 8, label: 'nothing ahead', tone: 'pivot' }],
          band: { from: 0, to: 7, label: 'four pairs, then the guard' },
          note: 'ends in m',
        }),
        motifIds: SWAP_EVEN_ODD_MOTIFS,
      },
    ],
  },
] as const satisfies readonly SceneBookEntry[];
