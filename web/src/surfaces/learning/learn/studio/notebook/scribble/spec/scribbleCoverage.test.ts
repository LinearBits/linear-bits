import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { SCRIBBLE_SPEC_IDS } from '@/content/_generated/scribbleSpecIds';
import { hasScribbleExplainer } from '../scribbleExplainers';
import { SCRIBBLE_COURSES as COURSES, SCRIBBLE_EXTRAS } from './scribbleScope';
import { seedGoAlternates } from './seedAlternates.testSupport';

/* Every problem in the scribble courses gets a doodle explainer; outside them,
   only the listed extras. The app learns which problems have one from the
   generated id list, so that list must match the spec files exactly. Every
   other solution such a problem ships gets its own explainer too. */

const problemsUrl = new URL(
  '../../../../../../../../../../linear-memory-language-oss/catalog/designed/problems/problems.json',
  import.meta.url,
);
const hasCatalog = existsSync(problemsUrl);
const problems = (hasCatalog ? JSON.parse(readFileSync(problemsUrl, 'utf8')) : []) as {
  id: string;
  course: { id: string };
}[];

const specFiles = Object.keys(import.meta.glob(['../specs/*/*.ts', '!../specs/**/*.test.ts'])).map(
  (path) => path.replace(/^.*\/([^/]+)\.ts$/, '$1'),
);

/** `<itemId>/<approachId>` for every alternate method's spec. */
const methodFiles = Object.keys(
  import.meta.glob(['../specs/*/*/*.ts', '!../specs/**/*.test.ts']),
).map((path) => path.replace(/^.*\/([^/]+\/[^/]+)\.ts$/, '$1'));

describe('scribble explainer coverage', () => {
  it('lists exactly the spec files (npm run export-scribble-specs)', () => {
    expect([...SCRIBBLE_SPEC_IDS].sort()).toEqual([...specFiles].sort());
  });

  it.skipIf(!hasCatalog)('covers every problem in the scribble courses', () => {
    const missing = problems
      .filter((problem) => COURSES.has(problem.course.id))
      .map((problem) => problem.id)
      .filter((id) => !hasScribbleExplainer(id));
    expect(missing).toEqual([]);
  });

  it.skipIf(!hasCatalog)('has no spec outside those courses except the listed extras', () => {
    const inCourses = new Set(
      problems.filter((problem) => COURSES.has(problem.course.id)).map((problem) => problem.id),
    );
    expect(specFiles.filter((id) => !inCourses.has(id) && !SCRIBBLE_EXTRAS.has(id))).toEqual([]);
  });

  it.skipIf(!hasCatalog)('has an explainer for every other solution of those problems', () => {
    const have = new Set(methodFiles);
    const missing = problems
      .filter((problem) => COURSES.has(problem.course.id) || SCRIBBLE_EXTRAS.has(problem.id))
      .flatMap((problem) =>
        seedGoAlternates(problem.id).map((row) => `${problem.id}/${row.approachId}`),
      )
      .filter((key) => !have.has(key));
    expect(missing).toEqual([]);
  });

  it('files every alternate method beside its reference explainer', () => {
    const references = new Set(specFiles);
    expect(methodFiles.filter((key) => !references.has(key.split('/')[0]!))).toEqual([]);
  });

  it('has an explainer for every listed extra', () => {
    expect([...SCRIBBLE_EXTRAS].filter((id) => !hasScribbleExplainer(id))).toEqual([]);
  });
});
