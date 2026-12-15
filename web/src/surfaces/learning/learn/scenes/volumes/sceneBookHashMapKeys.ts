import { requireHashMapKeyProblem } from '../problems/sceneHashMapKeyProblems';
import type { SceneMotifId } from '../sceneMotifs';
import { drawn, type SceneBookEntry } from '../sceneBookTypes';

/**
 * Two pages about the door rather than the room. A struct key is every field at
 * once, so the student who shares an ID with one entry and a name with another
 * matches neither; an email ledger is a key that owns nothing, forwarding each
 * address to a contact so that the answer can be counted off the disjoint-set
 * roots instead. In both, the wrong key produces a confident wrong number.
 */

const OBJECT_KEY_MOTIFS = [
  'hash-brown-map',
  'check-before-store',
  'shared-match-gate',
] as const satisfies readonly SceneMotifId[];

const DUPLICATE_CONTACT_MOTIFS = [
  'hash-brown-map',
  'parent-chain',
  'set-representative',
  'component-count',
] as const satisfies readonly SceneMotifId[];

/** Built keys: hash the whole value, or hash a door that only forwards. */
export const HASH_MAP_KEY_SCENE_ENTRIES = [
  {
    problem: requireHashMapKeyProblem('prep-hash-maps-object-as-key'),
    eyebrow: 'Every field is the key',
    method: 'Struct map · read with comma-ok',
    accent: 'amber',
    requiredMotifIds: OBJECT_KEY_MOTIFS,
    samples: [
      {
        id: 'object-key-whole-value-door',
        title: 'Whole Value Door',
        trigger: 'Every field, or it is another door',
        story:
          'Grade 95 files itself behind the door {ID 1, Name Ana}, and the student {ID 1, Name Ben} walks the same wall finding nothing, because the door number is every field at once — sharing the ID with Ana and the name with Ben buys no entry.',
        art: drawn({
          archetype: 'cubbies',
          caption: 'the struct is the door',
          // 1 where the grade index actually holds an entry for that student.
          values: [1, 1, 0, 0],
          labels: ['1·Ana', '2·Ben', '3·Cleo', '1·Ben'],
          marks: [0, 1],
          // The struct in hand: ID 1, the field that looks like an identity.
          secondary: [1],
          secondaryLabels: ['{1, Ben}'],
          focus: 3,
          band: { label: 'shares ID with Ana, name with Ben, matches neither' },
          note: '2 matched',
        }),
        motifIds: [...OBJECT_KEY_MOTIFS, 'state-tuple'],
      },
      {
        id: 'object-key-two-ok-reads',
        title: 'Two Ok Reads',
        trigger: 'Two ok reads, two doors, one score',
        story:
          'Mae and Lia both read back 88 with ok true, and the two identical scores sit behind two separate doors {ID 7, Name Mae} and {ID 8, Name Lia}, so the tally of successful reads is 2 matched and neither entry ever swallows the other.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'equal scores, two doors',
          // Top lane: the two students of Example 2, keyed by their whole struct.
          values: [7, 8],
          labels: ['{7, Mae}', '{8, Lia}'],
          // Bottom lane: what each door hands back. Identical, and still separate.
          secondary: [88, 88],
          secondaryLabels: ['88', '88'],
          marks: [0, 1],
          secondaryMarks: [0, 1],
          cursors: [
            { at: 0, label: 'ok', tone: 'read', step: 0 },
            { at: 1, label: 'ok', tone: 'read', step: 0 },
          ],
          band: { from: 0, to: 1 },
          note: '2 matched',
        }),
        motifIds: [...OBJECT_KEY_MOTIFS, 'paired-index', 'seen-set'],
      },
      {
        id: 'object-key-id-only-merge',
        title: 'One Field Merge',
        trigger: 'Keyed on ID? Ben inherits Ana’s 95',
        story:
          'Keying the index on s.ID alone hangs one door numbered 1 on the rail, Ana files 95 behind it, and {ID 1, Name Ben} then reads that same door, inherits a grade nobody gave him, and pushes Example 1 to 3 matched instead of 2.',
        art: drawn({
          archetype: 'rail',
          caption: 'ID alone merges two',
          // One door per ID: three doors for four students.
          values: [1, 2, 3],
          labels: ['ID 1', 'ID 2', 'ID 3'],
          marks: [0, 1],
          hollowMarks: [2],
          cursors: [{ at: 0, label: 'Ana and Ben', tone: 'pivot', step: 0 }],
          band: { from: 0, to: 0, label: 'one door, two different students' },
          note: 'answers 3, not 2',
        }),
        motifIds: [...OBJECT_KEY_MOTIFS, 'group-answer', 'state-tuple'],
      },
    ],
  },
  {
    problem: requireHashMapKeyProblem('prep-hash-maps-remove-duplicate-contacts'),
    eyebrow: 'Emails claim, contacts merge',
    method: 'Email ledger · union by root',
    accent: 'ice',
    requiredMotifIds: DUPLICATE_CONTACT_MOTIFS,
    samples: [
      {
        id: 'dupe-contacts-claim-or-union',
        title: 'Claim Or Union',
        trigger: 'Email seen? Union, never re-claim',
        story:
          'Contact 2 arrives holding b@x, finds that ledger door already stamped with contact 1, and unions the two instead of stamping it again, while c@x stands unclaimed until contact 3 takes it and contact 4 unions onto it a moment later.',
        art: drawn({
          archetype: 'cubbies',
          caption: 'one owner per email',
          // The owning contact id behind each email door.
          values: [1, 1, 3, 4],
          labels: ['a@x=1', 'b@x=1', 'c@x=3', 'd@x=4'],
          // The two doors that were found already stamped, so a union fired.
          marks: [1, 2],
          secondary: [2],
          secondaryLabels: ['contact 2'],
          focus: 1,
          band: { label: 'b@x already owned by 1 — union, do not re-claim' },
          note: 'claim or union',
        }),
        motifIds: [...DUPLICATE_CONTACT_MOTIFS, 'check-before-store', 'id-to-key'],
      },
      {
        id: 'dupe-contacts-two-roots-left',
        title: 'Two Roots Left',
        trigger: 'Count roots, not contact rows',
        story:
          'The four contacts hang under two roots — 1 under 2 through the shared b@x, 3 under 4 through the shared c@x — so the final pass asks find for each contact’s representative and keeps the root records #2 and #4: 2 unique rather than 4 records.',
        art: drawn({
          archetype: 'forest',
          caption: 'count roots, not contacts',
          // The four contact ids.
          values: [1, 2, 3, 4],
          labels: ['1', '2', '3', '4'],
          // Parent of each contact; a root is its own parent. union(c, owner) hangs the
          // owner's root under the newcomer, so 1 sits under 2 and 3 under 4.
          secondary: [1, 1, 3, 3],
          // One caption per root, in root order.
          secondaryLabels: ['root 2', 'root 4'],
          marks: [1, 3],
          focus: 3,
          band: { label: 'two roots — 2 unique' },
          note: '4 contacts, 2 people',
        }),
        motifIds: [
          ...DUPLICATE_CONTACT_MOTIFS,
          'path-compression',
          'same-root-skip',
          'group-answer',
        ],
      },
      {
        id: 'dupe-contacts-overwritten-parent',
        title: 'Overwritten Parent',
        trigger: 'parent[c] = owner loses the first link',
        story:
          'Contact 3 holds a@x and b@x, writes parent[3] = 1, then overwrites that same slot with parent[3] = 2, so the link to contact 1 is thrown away and three accounts belonging to one person come back as 2 unique.',
        art: drawn({
          archetype: 'graph',
          caption: 'second link erases the first',
          // Contacts 1, 2 and 3 of the counter-example.
          values: [1, 2, 3],
          labels: ['1', '2', '3'],
          // Flat edge pairs: 3–1 through a@x, then 3–2 through b@x.
          secondary: [2, 0, 2, 1],
          // Only the second write survives in parent[3].
          secondaryMarks: [1],
          marks: [2],
          focus: 2,
          band: { label: 'parent[3] rewritten — the first merge is gone' },
          note: 'answers 2, not 1',
        }),
        motifIds: [...DUPLICATE_CONTACT_MOTIFS, 'id-to-key', 'seen-set'],
      },
    ],
  },
] as const satisfies readonly SceneBookEntry[];
