import { type ScribbleSpec } from './scribbleSpec';
import { check, maxLen, stepProblems, type ExpectedCode } from './scribbleSpecRules';
import { codeLines } from './SpecGraphAndCodeScenes';
import { SCRIBBLE_COURSES, SCRIBBLE_EXTRAS } from './scribbleScope';
import { readRepoFile, seedGoAlternates } from './seedAlternates.testSupport';

/*
 * The contract every doodle spec must meet. Limits mirror the layout maths in
 * SpecScenes.tsx (text widths use the same 0.56em estimate), so a spec that
 * passes here fits its sheet. `specProblems` takes the spec's path under
 * specs/ (`<course>/<itemId>.ts` or `<course>/<itemId>/<approachId>.ts`).
 * Test-only: scribbleSpecs.test.ts runs it over every spec file.
 */

interface CatalogProblem {
  id: string;
  course: { id: string };
  referenceSolution: { text: string };
}

// The problem catalog lives in the memory-language sibling; without it the
// reference-code comparison is skipped unless the sibling is required.
const CATALOG_PATH = 'linear-memory-language/catalog/designed/problems/problems.json';

function readCatalog(): Map<string, CatalogProblem> | null {
  try {
    return new Map(
      (JSON.parse(readRepoFile(CATALOG_PATH)) as CatalogProblem[]).map((problem) => [
        problem.id,
        problem,
      ]),
    );
  } catch (error) {
    if (process.env.LINEARBITS_REQUIRE_MEMORY_LANGUAGE_SOURCE === '1') throw error;
    return null;
  }
}

const catalog = readCatalog();

/** The code a spec's code step must show: its alternate's row, else the reference. */
function expectedCode(spec: ScribbleSpec): ExpectedCode | null {
  const { solution } = spec;
  if (!solution) {
    if (!catalog) return null;
    return {
      text: catalog.get(spec.itemId)?.referenceSolution.text ?? '',
      source: 'the catalog reference solution',
    };
  }
  return {
    text:
      seedGoAlternates(spec.itemId).find((row) => row.approachId === solution.approachId)?.code ??
      '',
    source: `the ${solution.file} solution`,
  };
}

/** An alternate method's spec names one of the problem's Go variant rows. */
function solutionProblems(problems: string[], spec: ScribbleSpec, approachId: string | null) {
  check(
    problems,
    spec.methods === undefined,
    'methods are written by the exporter, never authored',
  );
  if (approachId === null) {
    check(problems, spec.solution === undefined, 'a reference spec has no solution block');
    return;
  }
  const { solution } = spec;
  if (!solution) {
    problems.push(`an alternate method's spec needs a solution block (${approachId})`);
    return;
  }
  check(
    problems,
    solution.approachId === approachId,
    `solution.approachId "${solution.approachId}" must match the file name "${approachId}"`,
  );
  const row = seedGoAlternates(spec.itemId).find((entry) => entry.approachId === approachId);
  if (!row) {
    problems.push(`"${approachId}" is not a Go alternate solution of ${spec.itemId}`);
    return;
  }
  check(problems, solution.label === row.label, `solution.label must be "${row.label}"`);
  check(problems, solution.file === row.file, `solution.file must be "${row.file}"`);
}

export function specProblems(path: string, spec: ScribbleSpec): string[] {
  const problems: string[] = [];
  // specs/<course>/<itemId>.ts, or specs/<course>/<itemId>/<approachId>.ts
  const [folder = '', fileId = '', approachId = null] = path
    .replace(/^(?:.*\/)?specs\//, '')
    .replace(/\.ts$/, '')
    .split('/');
  check(
    problems,
    spec.itemId === fileId,
    approachId
      ? `itemId "${spec.itemId}" must match the folder name "${fileId}"`
      : `itemId "${spec.itemId}" must match the file name "${fileId}"`,
  );
  solutionProblems(problems, spec, approachId);
  const problem = catalog?.get(spec.itemId);
  if (catalog) check(problems, !!problem, `"${spec.itemId}" is not a catalog problem id`);
  if (problem) {
    check(
      problems,
      SCRIBBLE_COURSES.has(problem.course.id) || SCRIBBLE_EXTRAS.has(problem.id),
      `"${spec.itemId}" is in course ${problem.course.id}`,
    );
    check(
      problems,
      problem.course.id === folder,
      `"${spec.itemId}" belongs in specs/${problem.course.id}/`,
    );
  }
  maxLen(problems, 'title', spec.title, 40);
  maxLen(problems, 'kicker', spec.kicker, 80);
  check(
    problems,
    spec.steps.length >= 7 && spec.steps.length <= 12,
    `${spec.steps.length} steps (7–12)`,
  );
  const ids = spec.steps.map((step) => step.id);
  check(problems, new Set(ids).size === ids.length, 'duplicate step ids');
  const codeSteps = spec.steps.filter((step) => step.scene.kind === 'code').length;
  check(problems, codeSteps === 1, `${codeSteps} code steps (exactly 1)`);
  check(problems, spec.steps.at(-1)?.scene.kind === 'code', 'the last step must be the code step');
  const code = expectedCode(spec);
  spec.steps.forEach((step, index) => stepProblems(problems, step, index, code));
  return problems;
}

/*
 * Line coverage for a doodle spec's code scene: every line that does work
 * carries a note, so Type-along and the line explainer have something to say
 * on it. Control lines (for / if / switch / return) are all required; other
 * working lines need 80% coverage. Declarations, braces, imports, struct
 * fields and func signatures are not working lines; a field is two bare words,
 * so a keyword line like `return res` or `for {` never passes for one.
 */
const CONTROL_LINE = /^(for\b|if\b|} else if\b|switch\b|return\b.)/;
const SKIPPED_LINE = [
  /^$/,
  /^[{}()[\]]+[,;)]*$/,
  /^(import|package|type|func|\/\/|default:|} else \{$)/,
  /^"[\w./-]+"$/,
  /^(?!(return|for|go|defer|goto|case|select|var|const)\b)\w+(\s*,\s*\w+)*\s+[\w*.[\]{}]+(\s+`.*`)?$/,
];

export function codeNoteGaps(spec: ScribbleSpec): string[] {
  const problems: string[] = [];
  const scene = spec.steps.find((step) => step.scene.kind === 'code')?.scene;
  if (!scene || scene.kind !== 'code') return ['no code scene'];
  scene.notes.forEach((note, i) => {
    if (!note.role) problems.push(`note ${i} ("${note.match}") has no role`);
    if (!note.why) problems.push(`note ${i} ("${note.match}") has no why`);
  });
  const working = codeLines(scene).filter((line) => {
    const text = line.text.trim();
    return !SKIPPED_LINE.some((skip) => skip.test(text));
  });
  for (const line of working) {
    if (!line.note && CONTROL_LINE.test(line.text.trim())) {
      problems.push(`control line has no note: ${line.text.trim()}`);
    }
  }
  const noted = working.filter((line) => line.note).length;
  if (working.length && noted / working.length < 0.8) {
    problems.push(`only ${noted}/${working.length} working lines have a note (need 80%)`);
  }
  return problems;
}
