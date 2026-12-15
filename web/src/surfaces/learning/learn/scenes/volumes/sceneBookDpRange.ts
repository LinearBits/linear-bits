import { requireDpProblem } from '../problems/sceneDpProblems';
import type { SceneMotifId } from '../sceneMotifs';
import { drawn, type SceneBookEntry } from '../sceneBookTypes';

const PALINDROME_MOTIFS = [
  'matching-guards',
  'sealed-cell',
  'named-state',
  'width-first-fill',
] as const satisfies readonly SceneMotifId[];

const BURST_MOTIFS = [
  'last-move-in-range',
  'split-at-last',
  'running-best',
  'padded-ends',
] as const satisfies readonly SceneMotifId[];

/**
 * Range Theater — every cell is a span, and the widest span goes last.
 *
 * Both ledgers here are indexed by a pair of ends rather than one position, so
 * the fill order is by width: narrow spans seal first, and a wide cell reads
 * only spans strictly shorter than itself.
 */
export const DP_RANGE_SCENE_ENTRIES = [
  {
    problem: requireDpProblem('count-palindromic-substrings'),
    eyebrow: 'Same read both ways',
    method: 'Range table · match ends, trust inside',
    accent: 'ice',
    requiredMotifIds: PALINDROME_MOTIFS,
    samples: [
      {
        id: 'palin-matching-guards',
        title: 'Matching Guard Pair',
        trigger: 'Ends match? Read the inside',
        story:
          'The matching end guards agree, so this named cell has only one question left: it reads the parent cell holding the range inside them, finds it already sealed true, and seals itself true for good.',
        art: drawn({
          archetype: 'interval',
          caption: 'guards read inward',
          // "a b a b a" — the range 1…3 is "b a b": guards agree, interior is one sealed letter.
          values: [1, 2, 1, 2, 1],
          labels: ['a', 'b', 'a', 'b', 'a'],
          marks: [2],
          cursors: [
            { at: 1, label: 'l', tone: 'left' },
            { at: 3, label: 'r', tone: 'right' },
          ],
          band: { from: 1, to: 3, label: 'range l…r' },
          note: 'inner range sealed',
        }),
        motifIds: [...PALINDROME_MOTIFS, 'parent-cells'],
      },
      {
        id: 'palin-even-centre-seed',
        title: 'Twin Letter Seed',
        trigger: 'Two equal letters seed an even range',
        story:
          'Two identical letters touch with no interior to consult, so this seed cell is stamped true before any filling begins — the even center standing beside its odd twin, sealed on sight.',
        art: drawn({
          archetype: 'interval',
          caption: 'even center seed',
          // "b a a b": the even seed a·a is true with nothing inside it to consult.
          values: [2, 1, 1, 2],
          labels: ['b', 'a', 'a', 'b'],
          marks: [1, 2],
          cursors: [
            { at: 1, label: 'l', tone: 'left' },
            { at: 2, label: 'r', tone: 'right' },
          ],
          band: { from: 1, to: 2, label: 'even seed' },
          note: 'no interior',
        }),
        motifIds: [...PALINDROME_MOTIFS, 'seed-cells', 'twin-centres'],
      },
      {
        id: 'palin-range-verdict-table',
        title: 'Range Verdict Table',
        trigger: 'Read the shorter range first',
        story:
          'Each named cell answers one question — is this range a palindrome — and the scribe walk fills them shortest width first, so the corner cell finds the range two seats shorter already sealed true and the ledger closes with nine true cells.',
        art: drawn({
          archetype: 'grid',
          caption: 'range verdict table',
          // pal[l][r] for "ababa", row-major l = 0…4, r = 0…4; blanks are l > r.
          values: [1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 0, 0, 1, 0, 1, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1],
          labels: [
            'T',
            '·',
            'T',
            '·',
            'T',
            '',
            'T',
            '·',
            'T',
            '·',
            '',
            '',
            'T',
            '·',
            'T',
            '',
            '',
            '',
            'T',
            '·',
            '',
            '',
            '',
            '',
            'T',
          ],
          columns: 5,
          marks: [0, 2, 6, 12, 14, 18, 24],
          // pal[1][3] is the interior the corner cell pal[0][4] reads.
          secondaryMarks: [8],
          focus: 4,
          band: { label: 'shorter ranges sealed first' },
          note: 'nine true cells',
        }),
        motifIds: [...PALINDROME_MOTIFS, 'fill-order', 'parent-cells'],
      },
    ],
  },
  {
    problem: requireDpProblem('burst-balloons'),
    eyebrow: 'Neighbors keep changing',
    method: '2-D range table · choose the last burst',
    accent: 'amber',
    requiredMotifIds: BURST_MOTIFS,
    samples: [
      {
        id: 'burst-last-balloon-pinned',
        title: 'Last Balloon Pinned',
        trigger: 'Ask which balloon bursts last',
        story:
          'The scribes ask the last-move question — which balloon bursts last — and pin five as that choice, while the padded boundary holds still at both ends and the two parent cells flanking the pin add their sealed totals to the sum.',
        art: drawn({
          archetype: 'interval',
          caption: 'who bursts last',
          // [3, 1, 5] padded with 1 at both ends; bursting 5 last pays 1 × 5 × 1 = 5.
          values: [1, 3, 1, 5, 1],
          labels: ['1', '3', '1', '5', '1'],
          marks: [0, 4],
          cursors: [
            { at: 0, label: 'l', tone: 'left' },
            { at: 4, label: 'r', tone: 'right' },
          ],
          band: { from: 0, to: 4, label: 'open range (0, 4)' },
          focus: 3,
          note: '30 + 5 = 35',
        }),
        motifIds: [...BURST_MOTIFS, 'parent-cells'],
      },
      {
        id: 'burst-corner-coin-table',
        title: 'Corner Coin Table',
        trigger: 'Left range + right range + this pop',
        story:
          'Both sides seal before the whole: the corner cell reads its parent cell left of the pinned last balloon, adds the empty range right of it, and keeps the best-so-far total the padded boundary allows.',
        art: drawn({
          archetype: 'grid',
          caption: 'two sealed sides',
          // best[l][r] over the open interval, row-major l = 0…4, r = 0…4.
          values: [0, 0, 3, 30, 35, 0, 0, 0, 15, 30, 0, 0, 0, 0, 5, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
          labels: [
            '',
            '0',
            '3',
            '30',
            '35',
            '',
            '',
            '0',
            '15',
            '30',
            '',
            '',
            '',
            '0',
            '5',
            '',
            '',
            '',
            '',
            '0',
            '',
            '',
            '',
            '',
            '',
          ],
          columns: 5,
          marks: [1, 2, 7, 8, 9, 13, 14],
          // best[0][3] and best[3][4] — the two sides of the balloon chosen last.
          secondaryMarks: [3, 19],
          focus: 4,
          band: { label: 'best over every last choice' },
          note: 'k = 3 chosen',
        }),
        motifIds: [...BURST_MOTIFS, 'sealed-cell', 'parent-cells'],
      },
      {
        id: 'burst-widening-span-ladder',
        title: 'Widening Span Ladder',
        trigger: 'Seal narrow spans before wide ones',
        story:
          'Width-first filling climbs the ladder, every step reading only cells sealed at shorter widths, so by the widest span the best last-move choice is already waiting between the two padded ends.',
        art: drawn({
          archetype: 'ladder',
          caption: 'widen the span',
          // Sealed spans in width order: (0,2)=3, (1,3)=15, (0,3)=30, (0,4)=35.
          // The widest reads (0,3)=30, plus the empty (3,4)=0 and 1 × 5 × 1.
          values: [3, 15, 30, 35],
          labels: ['w2 · 3', 'w2 · 15', 'w3 · 30', 'w4 · 35'],
          marks: [0, 1],
          secondaryMarks: [2],
          focus: 3,
          band: { label: 'narrow spans finish first' },
          note: 'widths 2 → 4',
        }),
        motifIds: [...BURST_MOTIFS, 'width-first-fill', 'fill-order'],
      },
    ],
  },
] as const satisfies readonly SceneBookEntry[];
