import { requireStringProblemA } from '../problems/sceneStringProblemsA';
import type { SceneMotifId } from '../sceneMotifs';
import { drawn, type SceneBookEntry } from '../sceneBookTypes';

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

export const STRING_SCENE_ENTRIES_COUNTING1_PART_2 = [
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
