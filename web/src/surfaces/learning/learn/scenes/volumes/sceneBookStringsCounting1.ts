import { requireStringProblemA } from '../problems/sceneStringProblemsA';
import type { SceneMotifId } from '../sceneMotifs';
import { drawn, type SceneBookEntry } from '../sceneBookTypes';

/**
 * The typesetter's workshop, counter-vault wing: a wall of letter tallies, a
 * transform bench where the answer is rebuilt rather than edited, and shelves
 * keyed by whatever survives rearranging. Every scene here is a moment the
 * algorithm genuinely reaches, on one small worked example per problem.
 *
 * These eight problems all answer with a key or a count computed over whole
 * words, so the vocabulary is the vault's: letter masks, censuses that survive
 * rearranging, gap keys, tallies spent as they are emitted, an unlisted tail,
 * and one shared pile that judges every candidate without ever being spent.
 * Tokens from other volumes appear only where the picture is genuinely theirs —
 * a lookup that really is a hash map, a shelf that answers as a whole, a slot
 * that holds a net change rather than a total, two lanes walked in step.
 */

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

const GROUP_ANAGRAMS_MOTIFS = [
  'census-key',
  'frequency-ledger',
  'group-answer',
  'check-before-store',
] as const satisfies readonly SceneMotifId[];

const GROUP_SHIFTED_MOTIFS = [
  'gap-signature',
  'group-answer',
  'hash-brown-map',
] as const satisfies readonly SceneMotifId[];

const IS_ANAGRAM_MOTIFS = [
  'delta-ledger',
  'length-gate',
  'parallel-scan',
] as const satisfies readonly SceneMotifId[];

const IS_ISOMORPHIC_MOTIFS = [
  'two-way-pairing',
  'parallel-scan',
  'hash-brown-map',
  'check-before-store',
] as const satisfies readonly SceneMotifId[];

/** Strings, counter-vault wing: masks, tallies, censuses and gap keys. */
export const STRING_SCENE_ENTRIES_COUNTING1 = [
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
  {
    problem: requireStringProblemA('prep-strings-group-anagrams'),
    eyebrow: 'Same letters, any order',
    method: 'Letter census key · one shelf per key',
    accent: 'amber',
    requiredMotifIds: GROUP_ANAGRAMS_MOTIFS,
    samples: [
      {
        id: 'strings-group-anagrams-one-census',
        title: 'One Census',
        trigger: 'Rearranging cannot change the census',
        story:
          'Eat, tea and ate all reduce to the same census — one a, one e, one t — so the shelf is looked up before it is created and all three land together.',
        art: drawn({
          archetype: 'tally',
          caption: 'one census, three words',
          // The 26-slot census of "eat", "tea" and "ate" is identical: a1 e1 t1.
          values: [1, 1, 1],
          labels: ['a', 'e', 't'],
          marks: [0, 1, 2],
          band: { from: 0, to: 2 },
          note: 'eat tea ate',
        }),
        motifIds: GROUP_ANAGRAMS_MOTIFS,
      },
      {
        id: 'strings-group-anagrams-shelves-by-census',
        title: 'Shelves By Census',
        trigger: 'The answer is the shelf, not the word',
        story:
          'Each word is filed under its census, the shelf created only on first sight, and the answer is never one word but every word sharing a shelf — here three of them.',
        art: drawn({
          archetype: 'cubbies',
          caption: 'one shelf per census',
          // Row one is the a1e1t1 shelf; row two is the a1n1t1 shelf.
          values: [1, 1, 1, 1, 1, 1],
          labels: ['eat', 'tea', 'ate', 'tan', 'nat', 'ant'],
          marks: [0, 1, 2],
          focus: 0,
          secondary: [2],
          secondaryLabels: ['shelves'],
          band: { label: 'a1e1t1 above · a1n1t1 below' },
          note: '2 shelves',
        }),
        motifIds: [...GROUP_ANAGRAMS_MOTIFS, 'hash-brown-map'],
      },
      {
        id: 'strings-group-anagrams-glued-digits',
        title: 'Glued Digits',
        trigger: 'Join counts without a separator',
        story:
          'Eleven a’s with one b and one a with eleven b’s hold different censuses, yet unseparated counts collide, so the first-sight check finds a shelf already there and answers for both words.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'mirrored counts collide',
          // [11, 1, 0, …] and [1, 11, 0, …] both flatten to "1110…" without a separator.
          values: [11, 1, 0],
          labels: ['a 11', 'b 1', 'c 0'],
          secondary: [1, 11, 0],
          secondaryLabels: ['a 1', 'b 11', 'c 0'],
          marks: [0, 1],
          secondaryMarks: [1, 0],
          cursors: [{ at: 0, label: 'joins to 1110', tone: 'pivot' }],
          band: { from: 0, to: 2 },
          note: 'keys collide',
        }),
        motifIds: GROUP_ANAGRAMS_MOTIFS,
      },
    ],
  },
  {
    problem: requireStringProblemA('prep-strings-group-shifted-strings'),
    eyebrow: 'Same shift, any letters',
    method: 'Gap key · one shelf per gap sequence',
    accent: 'ice',
    requiredMotifIds: GROUP_SHIFTED_MOTIFS,
    samples: [
      {
        id: 'strings-group-shifted-steps-between-letters',
        title: 'Steps Between Letters',
        trigger: 'Key on gaps, not on letters',
        story:
          'Abc’s key is not its letters but the distances between them, plus one then plus one, and that pair of gaps is what the map looks up to find the shelf abc belongs on.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'the steps between letters',
          // "abc": gap 0 sits between a and b, gap 1 between b and c.
          values: [1, 2, 3],
          labels: ['a', 'b', 'c'],
          secondary: [1, 1],
          secondaryLabels: ['+1', '+1'],
          marks: [1, 2],
          secondaryMarks: [0, 1],
          cursors: [{ at: 0, label: 'letters ignored', tone: 'read' }],
          band: { from: 0, to: 2 },
          note: 'key 1·1',
        }),
        motifIds: GROUP_SHIFTED_MOTIFS,
      },
      {
        id: 'strings-group-shifted-wrap-at-z',
        title: 'Wrap At Z',
        trigger: 'Minus one wraps to twenty-five',
        story:
          'Az steps twenty-five forward and ba steps minus one, which the modulo folds to the same twenty-five, so the map hands both words the one shelf that answers for the pair.',
        art: drawn({
          archetype: 'ring',
          caption: 'the alphabet closes',
          // The seam between z and a: (a − b + 26) % 26 = 25, exactly az's gap.
          values: [1, 2, 3, 4, 5, 6],
          labels: ['a', 'b', '…', 'x', 'y', 'z'],
          marks: [0, 1, 5],
          cursors: [
            { at: 0, label: 'a', tone: 'left' },
            { at: 5, label: 'z', tone: 'right' },
          ],
          band: { from: 5, to: 0, label: 'gap 25 both ways' },
          note: '−1 folds to 25',
        }),
        motifIds: [...GROUP_SHIFTED_MOTIFS, 'wrap-seam'],
      },
      {
        id: 'strings-group-shifted-letters-irrelevant',
        title: 'Letters Irrelevant',
        trigger: 'Shifted words share one shelf',
        story:
          'Six words file under just two gap keys, and because the map keys on distances and never on letters, the shelf answering for abc also answers for xyz, which shares no letter with it.',
        art: drawn({
          archetype: 'cubbies',
          caption: 'shelved by gap sequence',
          // Row one is the 1·1 shelf; row two is the 25 shelf (az, ba, cb).
          values: [1, 1, 1, 1, 1, 1],
          labels: ['abc', 'bcd', 'xyz', 'az', 'ba', 'cb'],
          marks: [0, 1, 2],
          focus: 2,
          secondary: [2],
          secondaryLabels: ['shelves'],
          band: { label: 'key 1·1 above · key 25 below' },
          note: '2 shelves',
        }),
        motifIds: GROUP_SHIFTED_MOTIFS,
      },
    ],
  },
  {
    problem: requireStringProblemA('prep-strings-is-anagram'),
    eyebrow: 'Same multiset or not',
    method: 'One tally · s adds, t subtracts',
    accent: 'amber',
    requiredMotifIds: IS_ANAGRAM_MOTIFS,
    samples: [
      {
        id: 'strings-is-anagram-lengths-agree',
        title: 'Lengths Agree',
        trigger: 'Unequal lengths cannot cancel',
        story:
          'Rat and car both weigh three letters, so the length gate opens and one shared walk begins; each slot then holds a net change that cancels to nothing only if both words use that letter equally often.',
        art: drawn({
          archetype: 'scale',
          caption: 'the lengths agree',
          // Equal length is necessary, never sufficient: "rat" and "car" pass this gate.
          values: [3, 3],
          labels: ['s: rat', 't: car'],
          band: { label: 'equal length is only the gate' },
          note: 'the tally decides',
        }),
        motifIds: IS_ANAGRAM_MOTIFS,
      },
      {
        id: 'strings-is-anagram-two-signs',
        title: 'Two Signs',
        trigger: 's adds, t subtracts, zero wins',
        story:
          'The shared walk adds every letter of rat and subtracts every letter of car, so a and r cancel to nothing while c sits at minus one and t at plus one.',
        art: drawn({
          archetype: 'rail',
          caption: 'one tally, two signs',
          // After the full pass over "rat" and "car": a 0, c −1, r 0, t +1.
          // r is in both words, so it cancels; t is s-only and c is t-only.
          values: [1, 1, 1, 1],
          labels: ['a 0', 'c −1', 'r 0', 't +1'],
          marks: [1, 3],
          hollowMarks: [0, 2],
          cursors: [{ at: 1, label: 'not zero', tone: 'pivot' }],
          band: { from: 0, to: 3, label: 'zero everywhere means anagram' },
          note: 'answer false',
        }),
        motifIds: [...IS_ANAGRAM_MOTIFS, 'frequency-ledger'],
      },
      {
        id: 'strings-is-anagram-unread-letter',
        title: 'The Unread Letter',
        trigger: 'No length check, extra letter unread',
        story:
          'Skipping the length gate lets the shared walk end after three letters, where every slot has canceled to nothing, and t’s fourth b is never read into any net counter at all.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'the fourth letter is never read',
          // "aab" against "aabb": the shared index range stops at 3.
          values: [1, 1, 1],
          labels: ['a', 'a', 'b'],
          secondary: [1, 1, 1, 1],
          secondaryLabels: ['a', 'a', 'b', 'b'],
          marks: [0, 1, 2],
          secondaryMarks: [0, 1, 2],
          cursors: [{ at: 3, label: 'never read', tone: 'pivot', lane: 'bottom' }],
          band: { from: 0, to: 2 },
          note: 'lengths differ',
        }),
        motifIds: IS_ANAGRAM_MOTIFS,
      },
    ],
  },
  {
    problem: requireStringProblemA('prep-strings-is-isomorphic'),
    eyebrow: 'Letters pair one-to-one',
    method: 'Two maps · both directions must agree',
    accent: 'ice',
    requiredMotifIds: IS_ISOMORPHIC_MOTIFS,
    samples: [
      {
        id: 'strings-is-isomorphic-both-ways-hold',
        title: 'Both Ways Hold',
        trigger: 'Both maps must agree',
        story:
          'The twin walk reaches the second g and checks the map before writing anything: g already points at d, and d already points back at g, so the pair holds.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'both lanes step together',
          // "egg" against "add": e ↔ a and g ↔ d, and the third column repeats g ↔ d.
          values: [1, 2, 3],
          labels: ['e', 'g', 'g'],
          secondary: [1, 2, 3],
          secondaryLabels: ['a', 'd', 'd'],
          marks: [0, 1, 2],
          secondaryMarks: [0, 1, 2],
          cursors: [{ at: 2, label: 'g meets d again', tone: 'read' }],
          band: { from: 0, to: 2 },
          note: 'egg ≅ add',
        }),
        motifIds: IS_ISOMORPHIC_MOTIFS,
      },
      {
        id: 'strings-is-isomorphic-filed-twice',
        title: 'Filed Twice',
        trigger: 'Record both directions at once',
        story:
          'Every new pair the twin walk meets is looked up in both maps before either is written, so e to a is filed beside a to e and the two can never disagree.',
        art: drawn({
          archetype: 'cubbies',
          caption: 'every pair is filed twice',
          // Row one is map1 (s → t); row two is map2 (t → s), the same pairs mirrored.
          values: [1, 1, 1, 1],
          labels: ['e→a', 'g→d', 'a→e', 'd→g'],
          marks: [0, 1],
          focus: 2,
          secondary: [2],
          secondaryLabels: ['pairs'],
          band: { label: 'map1 and map2 always agree' },
          note: 'a bijection',
        }),
        motifIds: IS_ISOMORPHIC_MOTIFS,
      },
      {
        id: 'strings-is-isomorphic-one-map-lies',
        title: 'One Map Lies',
        trigger: 'One map cannot catch a collision',
        story:
          'Walking ab beside aa, a forward map alone never complains when b asks for a, because only the backward map’s check before writing would find a already claimed — and a partner claimed once can be shared with nobody.',
        art: drawn({
          archetype: 'rail',
          caption: 'two letters, one partner',
          // "ab" against "aa": a → a and b → a satisfy the forward map alone.
          values: [1, 1],
          labels: ['a → a', 'b → a'],
          marks: [0, 1],
          cursors: [{ at: 1, label: 'a already claimed', tone: 'pivot' }],
          band: { from: 0, to: 1, label: 'one map never complains' },
          note: 'answer false',
        }),
        motifIds: [...IS_ISOMORPHIC_MOTIFS, 'seen-set'],
      },
    ],
  },
] as const satisfies readonly SceneBookEntry[];
