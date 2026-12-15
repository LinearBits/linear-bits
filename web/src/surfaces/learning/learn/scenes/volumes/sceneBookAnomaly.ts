import type { SceneMotifId } from '../sceneMotifs';
import { drawn, requireMemoryProblem, type SceneBookEntry } from '../sceneBookTypes';

const DUP_MISSING_MOTIFS = [
  'xor-cancel',
  'bit-splitter',
  'frequency-ledger',
] as const satisfies readonly SceneMotifId[];

const FIND_DUP_MOTIFS = [
  'value-as-door',
  'tortoise-hare',
  'cycle-loop',
  'reset-and-meet',
] as const satisfies readonly SceneMotifId[];

/**
 * Anomaly Lab: specimen tags that should read 1..n, and the numbered doors a
 * repeated tag quietly loops through.
 *
 * Both entries trace one worked example end to end.
 * Duplicate & missing: expected [1..6] against observed [3,1,2,5,3,6] — the
 * full XOR is 7, whose low bit sorts the odd room down to the duplicate 3 and
 * the even room down to the missing 4.
 * Find the duplicate: nums = [1,2,5,6,2,3,4] read as doors, so 0→1→2→5→3→6→4→2
 * runs a two-door hall (0→1) into the five-door ring 2→5→3→6→4; the tortoise
 * and hare meet at door 6, and because the hall is two doors long the reset
 * takes exactly two steps to meet again at the cycle entrance, door 2.
 */
export const ANOMALY_SCENE_ENTRIES = [
  {
    problem: requireMemoryProblem('prep-arrays-find-duplicate-and-missing'),
    eyebrow: 'Two anomalies, constant space',
    method: 'XOR + split bit · name the repeat',
    accent: 'amber',
    requiredMotifIds: DUP_MISSING_MOTIFS,
    samples: [
      {
        id: 'dup-missing-cancelling-lanes',
        title: 'Tag Ledger Lanes',
        trigger: 'Every expected tag meets its twin',
        story:
          'Lab XORs every expected tag 1…n against the observed tags. Perfect pairs cancel; what remains is dup ⊕ missing — one glowing mixed signal, not two names yet.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'tags cancel in pairs',
          values: [1, 2, 3, 4, 5, 6],
          secondary: [3, 1, 2, 5, 3, 6],
          cursors: [
            { at: 3, label: 'miss?', tone: 'left' },
            { at: 4, label: 'dup?', tone: 'pivot', lane: 'bottom' },
          ],
          marks: [3],
          secondaryMarks: [4],
          note: 'xor leaves 7',
        }),
        motifIds: [...DUP_MISSING_MOTIFS, 'parallel-scan'],
      },
      {
        id: 'dup-missing-suspect-rooms',
        title: 'Two Suspect Rooms',
        trigger: 'One bit sends them to two rooms',
        story:
          'Pick a bit set in the mixed signal. Odd room and even room each XOR down to one suspect. One room holds the duplicate, the other the missing — the bit split is step two.',
        art: drawn({
          archetype: 'cubbies',
          caption: 'one bit two rooms',
          values: [3, 1, 5, 3, 2, 0, 6],
          labels: ['3', '1', '5', '3', '2', '', '6'],
          marks: [0, 3],
          secondary: [7],
          secondaryLabels: ['dup ⊕ missing'],
          band: { label: 'odd tags above · even tags below' },
          note: '3 doubles · 4 absent',
        }),
        motifIds: DUP_MISSING_MOTIFS,
      },
      {
        id: 'dup-missing-suspect-scale',
        title: 'Suspect Weigh-In',
        trigger: 'Twice-seen sinks; nothing is summed',
        story:
          'Weigh both suspects against the tray: the one found twice is duplicate; the empty cubby is missing. The linear scan names which XOR survivor is which.',
        art: drawn({
          archetype: 'scale',
          caption: 'weigh the suspects',
          values: [2, 0],
          labels: ['tag 3', 'tag 4'],
          band: { label: 'one closing tally decides' },
          note: 'no sums to overflow',
        }),
        motifIds: [...DUP_MISSING_MOTIFS, 'survivor-count'],
      },
    ],
  },
  {
    problem: requireMemoryProblem('prep-arrays-find-duplicate-number'),
    eyebrow: 'Values point to indices',
    method: 'Door graph · meet, reset, meet again',
    accent: 'ice',
    requiredMotifIds: FIND_DUP_MOTIFS,
    samples: [
      {
        id: 'find-dup-numbered-doors',
        title: 'Numbered Specimen Doors',
        trigger: 'Cannot sort it, cannot mark it',
        story:
          'Sealed glass row: door i leads to door nums[i]. n+1 tags, n doors → a cycle. Floyd’s graph view is the solution setup — no sorting, no modifying the array.',
        art: drawn({
          archetype: 'rail',
          caption: 'each value a door',
          values: [1, 2, 5, 6, 2, 3, 4],
          cursors: [
            { at: 1, label: 'tort', tone: 'read' },
            { at: 2, label: 'hare', tone: 'left' },
          ],
          marks: [1, 4],
          note: 'unsorted · read-only',
        }),
        motifIds: FIND_DUP_MOTIFS,
      },
      {
        id: 'find-dup-looping-corridor',
        title: 'Looping Door Corridor',
        trigger: 'Two doors in, then a five-door ring',
        story:
          'Slow walker one door, fast walker two doors, until they collide inside the loop. That meeting proves a cycle; it is not yet the duplicate entrance.',
        art: drawn({
          archetype: 'ring',
          caption: 'ring past the two-door hall',
          values: [2, 5, 3, 6, 4],
          cursors: [
            { at: 0, label: 'from hall', tone: 'pivot' },
            { at: 2, label: 'tort', tone: 'read' },
            { at: 1, label: 'hare', tone: 'left' },
          ],
          marks: [3],
          note: 'meet next step',
        }),
        motifIds: FIND_DUP_MOTIFS,
      },
      {
        id: 'find-dup-reset-meeting',
        title: 'Second Meeting Lanes',
        trigger: 'Reset one runner, meet at the door',
        story:
          'Tortoise restarts at door 0; hare waits at the meeting. Both walk one door at a time; they meet at the entrance — the duplicate value. Reset-and-rewalk is the second half of Floyd.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'reset and meet',
          values: [1, 2, 5, 6, 2, 3, 4],
          secondary: [1, 2, 5, 6, 2, 3, 4],
          cursors: [
            { at: 1, label: 'tort', tone: 'read' },
            { at: 4, label: 'hare', tone: 'left', lane: 'bottom' },
          ],
          marks: [1],
          secondaryMarks: [4],
          band: { from: 0, to: 1 },
          note: 'both read 2',
        }),
        motifIds: FIND_DUP_MOTIFS,
      },
    ],
  },
] as const satisfies readonly SceneBookEntry[];
