import { requireStringProblemA } from '../problems/sceneStringProblemsA';
import type { SceneMotifId } from '../sceneMotifs';
import { drawn, type SceneBookEntry } from '../sceneBookTypes';

const COUNT_WORDS_ADDED_LETTER_MOTIFS = [
  'letter-mask',
  'seen-set',
  'hash-brown-map',
] as const satisfies readonly SceneMotifId[];

const CUSTOM_SORT_STRING_MOTIFS = [
  'frequency-ledger',
  'spent-tally',
  'unlisted-tail',
  'rebuilt-output',
] as const satisfies readonly SceneMotifId[];

const SUBSET_WORDS_MOTIFS = [
  'frequency-ledger',
  'shared-pile',
  'parallel-scan',
] as const satisfies readonly SceneMotifId[];

const FIRST_UNIQUE_MOTIFS = [
  'frequency-ledger',
  'shared-pile',
  'string-order-answer',
] as const satisfies readonly SceneMotifId[];

export const STRING_SCENE_ENTRIES_COUNTING1_PART_1 = [
  {
    problem: requireStringProblemA('prep-strings-count-words-obtained-after-adding-a-letter'),
    eyebrow: 'One letter added',
    method: 'Letter masks · drop a bit, look it up',
    accent: 'amber',
    requiredMotifIds: COUNT_WORDS_ADDED_LETTER_MOTIFS,
    samples: [
      {
        id: 'strings-count-words-added-letter-letters-become-bits',
        title: 'Letters Become Bits',
        trigger: 'Distinct letters mean a mask',
        story:
          'Because every start word holds distinct letters, act’s tallies never pass one, so the word collapses to the set of letters it holds and files into the stamped mask set as three lit bits.',
        art: drawn({
          archetype: 'tally',
          caption: 'no tally passes one',
          // "act": distinct letters, so every count is exactly 1 — a mask, not a census.
          values: [1, 1, 1],
          labels: ['a', 'c', 't'],
          marks: [0, 1, 2],
          band: { from: 0, to: 2 },
          note: 'start word act',
        }),
        motifIds: [...COUNT_WORDS_ADDED_LETTER_MOTIFS, 'frequency-ledger'],
      },
      {
        id: 'strings-count-words-added-letter-drop-the-k',
        title: 'Drop The K',
        trigger: 'Clear one bit, look the mask up',
        story:
          'Tack clears its k bit, and the mask of the three letters left is act’s own mask, which the lookup finds already stamped in the start set, so this target counts once and stops.',
        art: drawn({
          archetype: 'rail',
          caption: 'clear exactly one bit',
          // Target "tack" against start set {act, ant}: clearing k leaves {a, c, t}.
          values: [1, 1, 1, 1, 1],
          labels: ['a', 'c', 'k', 'n', 't'],
          marks: [0, 1, 4],
          hollowMarks: [3],
          cursors: [{ at: 2, label: 'clear k', tone: 'pivot' }],
          band: { from: 0, to: 4, label: 'tack minus k is act' },
          note: 'hit: counted',
        }),
        motifIds: COUNT_WORDS_ADDED_LETTER_MOTIFS,
      },
      {
        id: 'strings-count-words-added-letter-no-bit-spare',
        title: 'No Bit Spare',
        trigger: 'Every reduced mask misses',
        story:
          'Act clears each of its own bits in turn — leaving the masks of ct, at, then ac — and the lookup finds none of the three stamped in the start set, so it counts nothing.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'three drops, three misses',
          // Target "act" reduced three ways, against the start masks {act, ant}.
          values: [1, 1, 1],
          labels: ['ct', 'at', 'ac'],
          secondary: [1, 1],
          secondaryLabels: ['act', 'ant'],
          cursors: [{ at: 0, label: 'no hit', tone: 'pivot' }],
          band: { from: 0, to: 2 },
          note: 'act counts nothing',
        }),
        motifIds: COUNT_WORDS_ADDED_LETTER_MOTIFS,
      },
    ],
  },
  {
    problem: requireStringProblemA('prep-strings-custom-sort-string'),
    eyebrow: 'Order dictates the front',
    method: 'Tally + order walk · rebuild the output',
    accent: 'ice',
    requiredMotifIds: CUSTOM_SORT_STRING_MOTIFS,
    samples: [
      {
        id: 'strings-custom-sort-count-before-writing',
        title: 'Count Before Writing',
        trigger: 'Tally s before writing anything',
        story:
          'Every character of abcd is tallied before a single letter is written, because order spends each of its letters in one run of all its copies, so those counts must be complete first — and d, which order never mentions, is counted too so it is not lost.',
        art: drawn({
          archetype: 'tally',
          caption: 'count s before writing',
          // s = "abcd", order = "cba": one of each, and d is the character order forgets.
          values: [1, 1, 1, 1],
          labels: ['a', 'b', 'c', 'd'],
          marks: [0, 1, 2, 3],
          band: { from: 0, to: 3 },
          note: 's = abcd',
        }),
        motifIds: CUSTOM_SORT_STRING_MOTIFS,
      },
      {
        id: 'strings-custom-sort-order-leads',
        title: 'Order Leads',
        trigger: 'Order fixes the front of the answer',
        story:
          'Walking order appends c, then b, then a to the bench, spending each tally down to zero as it emits it, so the rebuilt string already reads cba while d, which order never lists, still waits its turn at the back.',
        art: drawn({
          archetype: 'rail',
          caption: 'the front grows rightwards',
          // Output after walking order "cba"; d has not been appended yet.
          values: [1, 1, 1, 1],
          labels: ['c', 'b', 'a', 'd'],
          marks: [0, 1, 2],
          hollowMarks: [3],
          cursors: [{ at: 2, label: 'order ends', tone: 'write' }],
          band: { from: 0, to: 2, label: 'order dictates the front' },
          note: 'd still owed',
        }),
        motifIds: CUSTOM_SORT_STRING_MOTIFS,
      },
      {
        id: 'strings-custom-sort-unlisted-tail',
        title: 'The Unlisted Tail',
        trigger: 'Unlisted characters ride at the back',
        story:
          'Order spends the a, b and c tallies to zero as it emits them, so the vault’s one surviving count is d; it is appended after everything order dictated, because a letter order never lists may go anywhere but must not be dropped.',
        art: drawn({
          archetype: 'cubbies',
          caption: 'one count still standing',
          // The vault after the order walk: only d, which order never mentions, is left.
          values: [1, 1, 1, 1],
          labels: ['a·0', 'b·0', 'c·0', 'd·1'],
          marks: [3],
          focus: 3,
          secondary: [1],
          secondaryLabels: ['still owed'],
          band: { label: 'a, b and c are spent; d is not' },
          note: 'answer cbad',
        }),
        motifIds: CUSTOM_SORT_STRING_MOTIFS,
      },
    ],
  },
  {
    problem: requireStringProblemA('prep-strings-find-all-subset-words'),
    eyebrow: 'Does the word fit',
    method: 'One text tally · judge every word on it',
    accent: 'amber',
    requiredMotifIds: SUBSET_WORDS_MOTIFS,
    samples: [
      {
        id: 'strings-subset-words-the-pile-stands',
        title: 'The Pile Stands',
        trigger: 'Count text once, never spend it',
        story:
          'Text abacd is counted once into the vault, two a’s and one each of b, c and d, and that one shared pile is never spent, so every word in the list is weighed against the same counts, slot by slot.',
        art: drawn({
          archetype: 'tally',
          caption: 'the pile, counted once',
          // text = "abacd": a appears twice, b, c and d once each.
          values: [2, 1, 1, 1],
          labels: ['a', 'b', 'c', 'd'],
          marks: [0],
          band: { from: 0, to: 3 },
          note: 'text abacd',
        }),
        motifIds: SUBSET_WORDS_MOTIFS,
      },
      {
        id: 'strings-subset-words-word-against-pile',
        title: 'Word Against Pile',
        trigger: 'Word count never exceeds text count',
        story:
          'Aab’s own counts run in a second lane beside the shared text pile, and the two lanes are read slot against slot, so the word fits without ever spending a letter from that pile.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'word beside the pile',
          // "aab" needs a×2 and b×1; the text pile holds a×2, b×1, c×1, d×1.
          values: [2, 1, 0, 0],
          labels: ['a 2', 'b 1', 'c 0', 'd 0'],
          secondary: [2, 1, 1, 1],
          secondaryLabels: ['a 2', 'b 1', 'c 1', 'd 1'],
          marks: [0, 1],
          secondaryMarks: [0, 1],
          cursors: [{ at: 1, label: 'b fits', tone: 'read' }],
          band: { from: 0, to: 3 },
          note: 'aab fits',
        }),
        motifIds: SUBSET_WORDS_MOTIFS,
      },
      {
        id: 'strings-subset-words-one-b-short',
        title: 'One B Short',
        trigger: 'One letter short is a rejection',
        story:
          'Aabb wants two b’s while the shared pile counts only one, so comparing slot against slot fails the word outright, though the pile stays whole for whatever word is weighed next.',
        art: drawn({
          archetype: 'scale',
          caption: 'two b against one',
          // The b slot alone decides: word count 2 against text count 1.
          values: [2, 1],
          labels: ['aabb needs 2', 'pile has 1'],
          band: { label: 'the scarcer slot decides' },
          note: 'aabb fails',
        }),
        motifIds: SUBSET_WORDS_MOTIFS,
      },
    ],
  },
  {
    problem: requireStringProblemA('prep-strings-find-first-unique-character'),
    eyebrow: 'First with count one',
    method: 'Tally pass · then rescan the string',
    accent: 'ice',
    requiredMotifIds: FIRST_UNIQUE_MOTIFS,
    samples: [
      {
        id: 'strings-first-unique-census-first',
        title: 'Census First',
        trigger: 'Count everything before answering',
        story:
          'One pass fills the vault for swiss — three s, one w, one i — and only then does the second pass begin, because a count answered early could not know what still lies ahead.',
        art: drawn({
          archetype: 'tally',
          caption: 'one pass, whole census',
          // s = "swiss": s×3, w×1, i×1.
          values: [3, 1, 1],
          labels: ['s', 'w', 'i'],
          marks: [1],
          band: { from: 0, to: 2 },
          note: 's = swiss',
        }),
        motifIds: FIRST_UNIQUE_MOTIFS,
      },
      {
        id: 'strings-first-unique-walk-the-string',
        title: 'Walk The String',
        trigger: 'Rescan by index, not by table',
        story:
          'The second pass rereads swiss in string order, judging every position against the same unspent tally, and stops at position one, where w reads exactly one, so the answer is that index and not the letter sitting there.',
        art: drawn({
          archetype: 'rail',
          caption: 'read the string in order',
          // "swiss": indices 0, 3 and 4 all carry the repeated s; index 1 answers.
          values: [1, 1, 1, 1, 1],
          labels: ['s', 'w', 'i', 's', 's'],
          marks: [1],
          hollowMarks: [0, 3, 4],
          cursors: [{ at: 1, label: 'count 1', tone: 'read' }],
          band: { from: 0, to: 1, label: 'first, in string order' },
          note: 'answer 1',
        }),
        motifIds: FIRST_UNIQUE_MOTIFS,
      },
      {
        id: 'strings-first-unique-alphabet-lies',
        title: 'Alphabet Lies',
        trigger: 'Table order returns the wrong index',
        story:
          'Every letter of cba counts one, so walking the string answers index zero, while reading the same vault alphabetically hands back a at index two — the position must come from the input, never from the table’s order.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'string order, not alphabet',
          // "cba": the string's first unique is c at 0; the table's first is a at 2.
          values: [1, 1, 1],
          labels: ['c', 'b', 'a'],
          secondary: [1, 1, 1],
          secondaryLabels: ['a·1', 'b·1', 'c·1'],
          marks: [0],
          secondaryMarks: [2],
          cursors: [
            { at: 0, label: 'answer 0', tone: 'read' },
            { at: 0, label: 'table says a', tone: 'pivot', lane: 'bottom' },
          ],
          band: { from: 0, to: 2 },
          note: 'index 0, not 2',
        }),
        motifIds: FIRST_UNIQUE_MOTIFS,
      },
    ],
  },
] as const satisfies readonly SceneBookEntry[];
