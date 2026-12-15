import { requireDpProblem } from '../problems/sceneDpProblems';
import type { SceneMotifId } from '../sceneMotifs';
import { drawn, type SceneBookEntry } from '../sceneBookTypes';

const CLIMBING_STAIRS_MOTIFS = [
  'seed-cells',
  'parent-cells',
  'sealed-cell',
  'fill-order',
] as const satisfies readonly SceneMotifId[];

const DECODE_WAYS_MOTIFS = [
  'one-two-doors',
  'dead-cell',
  'parent-cells',
  'fill-order',
] as const satisfies readonly SceneMotifId[];

const WORD_BREAK_MOTIFS = [
  'hash-brown-map',
  'lit-prefix',
  'sealed-cell',
  'fill-order',
] as const satisfies readonly SceneMotifId[];

/** The state workshop: one position, one meaningful answer, sealed cell by cell. */
export const DP_STATE_SCENE_ENTRIES = [
  {
    problem: requireDpProblem('climbing-stairs'),
    eyebrow: 'Count the ways',
    method: 'Rolling pair · add the two parents',
    accent: 'amber',
    requiredMotifIds: CLIMBING_STAIRS_MOTIFS,
    samples: [
      {
        id: 'climbing-stairs-seeded-rungs',
        title: 'Seeded Rungs',
        trigger: 'Seed the table before you climb',
        story:
          'Before any scribe climbs, two seed cells are stamped with one, and the scribe walk then runs strictly upward: each new cell may read only the sealed cells standing behind it.',
        art: drawn({
          archetype: 'ladder',
          caption: 'stamp the two seeds',
          values: [1, 1, 0, 0, 0, 0, 0, 0],
          labels: ['1', '1', '·', '·', '·', '·', '·', '·'],
          marks: [0, 1],
          cursors: [{ at: 2, label: 'scribe', tone: 'write' }],
          band: { label: 'seeds go in before the climb' },
          note: 'both seeds are 1',
        }),
        motifIds: CLIMBING_STAIRS_MOTIFS,
      },
      {
        id: 'climbing-stairs-two-parents',
        title: 'Two Parents Meet',
        trigger: 'Every step has two parents',
        story:
          'Above the two stamped seed cells the scribe pauses at rung four, reads the two parent cells sealed immediately behind it, and writes their sum into the cell before moving upward.',
        art: drawn({
          archetype: 'ladder',
          caption: 'two parents, one step',
          values: [1, 1, 2, 3, 5, 0, 0, 0],
          labels: ['1', '1', '2', '3', '5', '·', '·', '·'],
          marks: [0, 1, 2, 3],
          secondaryMarks: [2, 3],
          focus: 4,
          band: { label: 'each step reads the two behind it' },
          note: 'ways[4] = 3 + 2',
        }),
        motifIds: CLIMBING_STAIRS_MOTIFS,
      },
      {
        id: 'climbing-stairs-final-cell',
        title: 'Final Cell Read',
        trigger: 'Answer sits in the last sealed cell',
        story:
          'The table is sealed to its top cell, so the scribe reads that final cell aloud, keeps only the last two cells rolling forward, and lets every earlier cell fall away.',
        art: drawn({
          archetype: 'grid',
          caption: 'read the last cell',
          values: [1, 1, 2, 3, 5, 8, 13, 21],
          labels: ['1', '1', '2', '3', '5', '8', '13', '21'],
          columns: 8,
          marks: [0, 1, 2, 3, 4, 5, 6],
          secondaryMarks: [5, 6],
          focus: 7,
          band: { label: 'only the last two cells stay in memory' },
          note: 'n = 7 · answer 21',
        }),
        motifIds: [...CLIMBING_STAIRS_MOTIFS, 'rolling-cells'],
      },
    ],
  },

  {
    problem: requireDpProblem('decode-ways'),
    eyebrow: 'Count valid parses',
    method: 'Rolling ledger · add the doors that open',
    accent: 'ice',
    requiredMotifIds: DECODE_WAYS_MOTIFS,
    samples: [
      {
        id: 'decode-ways-two-doors',
        title: 'Two Doors Open',
        trigger: 'One digit fits, two digits may too',
        story:
          'The scribe walk runs left to right, and two doors stand at digit six: the one-digit door reads the parent cell just behind it, the two-digit door reaches one parent further back, and a zero never opens the one-digit door.',
        art: drawn({
          archetype: 'ladder',
          caption: 'two doors open',
          values: [1, 1, 2, 3],
          labels: ['1', '1', '2', '3'],
          marks: [0, 1, 2],
          secondaryMarks: [1, 2],
          focus: 3,
          band: { label: 'digits 2 · 2 · 6' },
          note: "'26' ≤ 26",
        }),
        motifIds: DECODE_WAYS_MOTIFS,
      },
      {
        id: 'decode-ways-zero-bricked',
        title: 'Zero Bricks Shut',
        trigger: 'A lone 0 decodes to nothing',
        story:
          'The scribe reaches a zero, finds its one-digit door bricked shut, and must take the two-digit door to the parent cell two places behind — if that door is barred too, the cell stays dead and no later cell can read it.',
        art: drawn({
          archetype: 'grid',
          caption: 'zero takes the pair door',
          values: [1, 1, 2, 3, 3, 3],
          labels: ['1', '1', '2', '3', '3', '3'],
          columns: 6,
          marks: [0, 1, 2, 3, 4],
          secondaryMarks: [3],
          focus: 5,
          band: { label: 'digits 2 2 6 1 0 — pen on the zero' },
          note: "only '10' works",
        }),
        motifIds: DECODE_WAYS_MOTIFS,
      },
      {
        id: 'decode-ways-last-block',
        title: 'Last Block Bracket',
        trigger: 'Which block ends the parse?',
        story:
          "Filling left to right, the parse's final block is either the single digit under the pen or the pair that ends there; with the pen on this zero the single block is illegal, so the last block must be the pair 10.",
        art: drawn({
          archetype: 'interval',
          caption: 'which block ends it',
          values: [2, 2, 6, 1, 0],
          labels: ['2', '2', '6', '1', '0'],
          marks: [0, 1, 2],
          focus: 4,
          band: { from: 3, to: 4, label: 'last block' },
          note: 'one digit or two',
        }),
        motifIds: DECODE_WAYS_MOTIFS,
      },
    ],
  },

  {
    problem: requireDpProblem('word-break'),
    eyebrow: 'Cut into words',
    method: 'Boolean ledger · a lit prefix starts a word',
    accent: 'amber',
    requiredMotifIds: WORD_BREAK_MOTIFS,
    samples: [
      {
        id: 'word-break-dark-ledger',
        title: 'Dark Ledger',
        trigger: 'Only the empty prefix starts lit',
        story:
          'Every ledger cell starts dark except the seed cell for the empty prefix, which is stamped lit, and no other cell lights until an earlier lit prefix and the dictionary agree on the letters between them.',
        art: drawn({
          archetype: 'ladder',
          caption: 'light the empty prefix',
          values: [1, 0, 0, 0, 0, 0, 0, 0],
          labels: ['T', '·', '·', '·', '·', '·', '·', '·'],
          marks: [0],
          cursors: [{ at: 1, label: 'scribe', tone: 'write' }],
          band: { label: 'ok[0] is the only lit cell' },
          note: 'ok[0] = true',
        }),
        motifIds: [...WORD_BREAK_MOTIFS, 'seed-cells'],
      },
      {
        id: 'word-break-backward-look',
        title: 'Backward Look',
        trigger: 'Look back one dictionary word',
        story:
          'The scribe holds the pen over cell seven and walks backward through sealed cells, reaching no further than the longest dictionary word, until lit cell four offers the letters d, o, g.',
        art: drawn({
          archetype: 'grid',
          caption: 'look back one word',
          values: [1, 0, 0, 1, 1, 0, 0, 0],
          labels: ['T', '·', '·', 'T', 'T', '·', '·', '?'],
          columns: 8,
          marks: [0, 3, 4],
          secondaryMarks: [4],
          focus: 7,
          band: { label: 'look back no further than the longest word' },
          note: "ok[4] + 'dog'",
        }),
        motifIds: [...WORD_BREAK_MOTIFS, 'bounded-lookback'],
      },
      {
        id: 'word-break-last-cut',
        title: 'Last Word Cut',
        trigger: 'A lit cell lets a word begin',
        story:
          'The lit prefix ending at four gives the last word permission to begin, so the scribe cuts the letters d, o, g from the sealed ledger and the dictionary stamps the final cell lit.',
        art: drawn({
          archetype: 'interval',
          caption: 'cut the last word',
          values: [1, 2, 3, 4, 5, 6, 7],
          labels: ['c', 'a', 't', 's', 'd', 'o', 'g'],
          marks: [0, 1, 2, 3],
          focus: 6,
          band: { from: 4, to: 6, label: 'dog · in the book' },
          note: 'ok[4] said yes',
        }),
        motifIds: WORD_BREAK_MOTIFS,
      },
    ],
  },
] as const satisfies readonly SceneBookEntry[];
