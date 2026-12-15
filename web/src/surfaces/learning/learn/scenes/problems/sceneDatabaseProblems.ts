import type { SceneProblem } from '../sceneBookTypes';

/**
 * Canonical database memory records.
 *
 * The array, DP and graph palaces all ship prose the Scene Book can adapt; the
 * database track ships none — its catalog items carry a SQL recipe string and a
 * row count, which is a specification, not a memory. A window function is also
 * the one place where the picture and the code disagree most often (people read
 * "top three" as "three rows"), so these records are authored by hand and are
 * the canonical source for the database topic.
 *
 * Ids are the Scene Book card ids; `studioItemId` carries the catalog plugin id
 * that "Open problem" resolves when it differs.
 */
const DATABASE_SCENE_PROBLEMS = [
  {
    id: 'department-salaries-core',
    family: 'grouped-rank',
    title: 'Department Top Three Salaries',
    invariant:
      'The number a row wears counts the distinct salaries in its own department that beat it, plus one — it restarts at 1 in every partition and never skips, so "top three" caps the numbers, never the rows.',
    steps: [
      'Partition by departmentId and order salary DESC inside the partition, so the numbering restarts per department instead of running down the whole table.',
      'Number with DENSE_RANK, never ROW_NUMBER or RANK: equal salaries must share one number and the next distinct salary must take the very next one.',
      'Filter the numbered rows in an outer query with WHERE rnk <= 3 — a window function cannot be referenced in the WHERE that computed it — and join Department for the name.',
    ],
    mnemonic: 'Partition, number the distinct salaries, keep three numbers — not three rows.',
    pitfall:
      'Reaching for ROW_NUMBER() instead of DENSE_RANK(): in IT the tied 85000 pair takes numbers 2 and 3, Will on 70000 lands on 4 rather than 3, the rnk <= 3 cut drops him, and Example 1 returns 5 rows instead of 6 — RANK() shares the tie at 2 but then skips straight to 4, losing Will the same way.',
    edgeCases: [
      'A department holding fewer than three distinct salaries returns everyone it has: Sales carries only Henry 80000 and Sam 60000, and both rows ship.',
      'Ties inflate the row count without inflating the numbers — three employees all on 100000 share number 1, so two more distinct salaries still qualify and one department can return well past three rows.',
      'Adding a tiebreak to the window, ORDER BY salary DESC, id, splits Joe and Randy into 2 and 3 and pushes Will out; the ORDER BY inside the window must carry salary alone.',
      'A department with no employees must contribute nothing: join Department to Employee inwards, because a LEFT JOIN manufactures one row with a NULL salary, and DENSE_RANK hands that lone row number 1 and the filter lets it through.',
    ],
    timeComplexity:
      'O(e log e) to sort each partition plus O(d log d) for the department join — O(d log d + e log e) overall',
    spaceComplexity: 'O(d + e) for the join hash table and the window partition buffers',
    studioItemId: 'prep-database-department-top-three-salaries',
  },
] as const satisfies readonly SceneProblem[];

type DatabaseSceneProblemId = (typeof DATABASE_SCENE_PROBLEMS)[number]['id'];

const BY_ID = new Map<string, SceneProblem>(
  DATABASE_SCENE_PROBLEMS.map((problem) => [problem.id, problem]),
);

/** The catalog plugin id resolves to the same record as the Scene Book card id. */
const ID_ALIASES: Readonly<Record<string, DatabaseSceneProblemId>> = {
  'prep-database-department-top-three-salaries': 'department-salaries-core',
};

export function requireDatabaseProblem(id: string): SceneProblem {
  const problem = BY_ID.get(ID_ALIASES[id] ?? id);
  if (!problem) throw new Error(`Scene Book database problem is missing: ${id}`);
  return problem;
}
