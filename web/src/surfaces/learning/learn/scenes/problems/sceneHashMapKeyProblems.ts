import type { SceneProblem } from '../sceneBookTypes';

/**
 * Canonical records for the two hash-map problems where the *key itself* is the
 * work.
 *
 * `sceneHashMapProblems.ts` covers the vault whose keys are given — a value, a
 * cost, a word — and whose interest is the tally written inside the slot. These
 * two are the opposite shape: the tally is trivial, and everything that can go
 * wrong goes wrong at the door. One builds a key out of a whole struct value and
 * has to resist keying on the field that looks like an identity; the other uses
 * a map of emails purely as an index into a disjoint-set forest, so the map
 * never holds the answer at all — the roots do.
 *
 * They share the family `built-key` and face each other for exactly that reason.
 * As with the rest of the hash-map topic there is no generated memory palace
 * worth adapting, so the prose here is authored by hand and is canonical; ids
 * are catalog item ids and are already their own plugin ids.
 */
const HASH_MAP_KEY_SCENE_PROBLEMS = [
  {
    id: 'prep-hash-maps-object-as-key',
    family: 'built-key',
    title: 'Object as key',
    invariant:
      'Two struct keys open the same door only when every field is equal, so {ID: 1, Name: "Ben"} is exactly as unrelated to {ID: 1, Name: "Ana"} as it is to a student never seen — the map keys on the whole value, never on the field that happens to look like an identity.',
    steps: [
      'Declare the index as gradeOf := map[Student]int so the compiler hashes and compares the whole struct value; every field the struct carries is part of the door number.',
      'File every grade row under its whole student: gradeOf[row.Student] = row.Grade — never under row.Student.ID or the name alone.',
      'Walk the students list in order and read with the two-value form grade, ok := gradeOf[s]; append {s, grade} only when ok is true, so a student listed twice gets two rows.',
    ],
    mnemonic: 'The whole struct is the door; one field off is a different room.',
    pitfall:
      'Keying on the field that reads like an id — gradeOf[s.ID] — which puts {ID: 1, Name: "Ana"} and {ID: 1, Name: "Ben"} behind one door, hands Ben the 95 nobody gave him, and answers 3 rows on Example 1 instead of 2. The mirror mistake is the one-value read if gradeOf[s] != 0, which silently drops every student whose real grade is 0.',
    edgeCases: [
      'Same ID, different Name ({ID: 1, Name: "Ana"} and {ID: 1, Name: "Ben"}): two distinct keys, so only Ana is found and Example 1 answers 2 rows.',
      'Same Name, different ID ({ID: 2, Name: "Ben"} and {ID: 1, Name: "Ben"}): also two distinct keys — the name is no more the identity than the ID is.',
      'Two rows holding the same grade (Mae and Lia both at 88 in Example 2): equal values never merge keys, so both students match and the answer is 2 rows.',
      'A struct carrying a slice, map, or function field is not comparable and will not compile as a Go map key; flatten it to a comparable form — a fixed-size array field, or a joined string — before keying on it.',
    ],
    timeComplexity:
      'O(n + g) expected for n listed students and g grade rows: g inserts, then n lookups — each hashes the whole struct, so its cost grows with the field sizes (the Name length), not with n',
    spaceComplexity:
      'O(g) for the index plus O(n) for the returned rows (one per listed student at most)',
  },
  {
    id: 'prep-hash-maps-remove-duplicate-contacts',
    family: 'built-key',
    title: 'Remove duplicate contacts',
    invariant:
      'Every email in the ledger names exactly one owning contact, and two contacts share a root exactly when the emails read so far already chain them together — so the forest never lags the ledger, and the distinct roots are the right groups for the part of the walk that has happened.',
    steps: [
      'Seed parent[i] = i for every contact, including any contact carrying no emails at all, so nobody can drop out of the count later.',
      'Walk each contact’s emails and check the ledger before storing: an email already owned unions this contact with that owner, an unowned email is claimed for this contact.',
      'Emit nothing while unioning — afterwards call find on every contact in input order and output the root contact’s own record, unchanged, the first time each root appears.',
    ],
    mnemonic: 'The email is the door; a second knock unions instead of claiming.',
    pitfall:
      'Writing parent[c] = owner instead of parent[find(owner)] = find(c). On contacts 1:[a@x], 2:[b@x], 3:[a@x, b@x] the third contact links itself to 1 and then overwrites that same slot to link to 2, throwing the first merge away, so three accounts belonging to one person come back as 2 unique.',
    edgeCases: [
      'No email shared anywhere (Example 2): nothing ever unions, every contact stays its own root, and the answer is 3 unique while the ledger still holds three entries.',
      'A contact with an empty email list claims no door and joins no union; it is counted only because the seeding step gave it a parent slot, and it answers as a group of one.',
      'One contact listing the same email twice meets its own claim on the second sighting — find(c) equals find(owner), the union is a no-op, and the count does not move.',
      'Merging is transitive, not pairwise: on 1:[a@x], 2:[b@x], 3:[a@x, b@x] contacts 1 and 2 share no email yet land in one group, so the answer is 1 unique.',
    ],
    timeComplexity:
      'O(n·e·log n) amortized for n contacts holding e emails each: the forest uses path halving without union by size, so a find costs O(log n) amortized; every ledger lookup is O(1) expected',
    spaceComplexity: 'O(n) parent slots plus O(n·e) ledger entries, one per distinct email',
  },
] as const satisfies readonly SceneProblem[];

const BY_ID = new Map<string, SceneProblem>(
  HASH_MAP_KEY_SCENE_PROBLEMS.map((problem) => [problem.id, problem]),
);

export function requireHashMapKeyProblem(id: string): SceneProblem {
  const problem = BY_ID.get(id);
  if (!problem) throw new Error(`Scene Book hash-map key problem is missing: ${id}`);
  return problem;
}
