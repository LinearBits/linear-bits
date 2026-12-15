import type { RunnerCase, RunnerJsonValue } from '@linear-anim/runtime/core/types';

/**
 * Pure run-output comparators shared by the judge, the run studio, the lesson
 * runner and the production runner-compatibility gate. They live under lib/run so
 * the gate's attested import closure does not reach UI or store modules.
 */

/** Lesson snippets compare stdout exactly, modulo line endings and one trailing newline. */
export function normalizeLessonRunOutput(value: string): string {
  const normalized = value.replace(/\r\n?/g, '\n');
  return normalized.endsWith('\n') ? normalized.slice(0, -1) : normalized;
}

export function lessonRunOutputMatches(actual: string, expected: string): boolean {
  return normalizeLessonRunOutput(actual) === normalizeLessonRunOutput(expected);
}

function runnerValueKey(value: RunnerJsonValue): string {
  if (Array.isArray(value)) return `[${value.map(runnerValueKey).join(',')}]`;
  if (value !== null && typeof value === 'object') {
    return `{${Object.entries(value)
      .sort(([left], [right]) => ordinalCompare(left, right))
      .map(([key, entry]) => `${JSON.stringify(key)}:${runnerValueKey(entry)}`)
      .join(',')}}`;
  }
  return JSON.stringify(value);
}

/**
 * `normalize: 'sort-inner'` canonicalization: sort each top-level array element
 * that is itself an array (one level deep, canonical-key order). Exported for the
 * runner-case generator so the embedded `expected` is stored pre-normalized.
 */
export function sortInnerArrays(value: RunnerJsonValue): RunnerJsonValue {
  if (!Array.isArray(value)) return value;
  return value.map(sortIfArray);
}

function sortIfArray(element: RunnerJsonValue): RunnerJsonValue {
  if (!Array.isArray(element)) return element;
  // Key each element once, not twice per comparison; the sort is stable either way.
  return element
    .map((value) => ({ value, key: runnerValueKey(value) }))
    .sort((left, right) => ordinalCompare(left.key, right.key))
    .map(({ value }) => value);
}

/**
 * Code-unit comparison, NOT localeCompare: ICU collation treats some characters
 * as ignorable, so two distinct keys can compare equal and a correct answer
 * would canonicalize order-dependently — i.e. get marked wrong.
 */
function ordinalCompare(left: string, right: string): number {
  return left < right ? -1 : left > right ? 1 : 0;
}

function parseRunnerOutput(
  actual: string,
): { parsed: true; value: RunnerJsonValue } | { parsed: false; value: string } {
  const trimmed = actual.replace(/\r\n/g, '\n').trim();
  try {
    return { parsed: true, value: JSON.parse(trimmed) as RunnerJsonValue };
  } catch {
    // The harness prints the result last, so a learner's own debug print used to
    // break every case: parsing the whole stdout failed and the case was marked
    // wrong. Fall back to the newest line that is valid JSON.
    const lines = trimmed.split('\n');
    for (let index = lines.length - 1; index >= 0; index -= 1) {
      const line = lines[index]?.trim() ?? '';
      if (!line) continue;
      try {
        return { parsed: true, value: JSON.parse(line) as RunnerJsonValue };
      } catch {
        continue;
      }
    }
    return { parsed: false, value: trimmed };
  }
}

// The comparator side of a check never changes between runs, so its canonical form
// is computed once per comparator. The cached entry is re-checked against the
// comparator's current fields, so a comparator rebuilt in place is never served stale.
type ExpectedCanonicalForm = {
  expected: unknown;
  normalize: unknown;
  form: string | readonly string[];
};
const expectedCanonicalForms = new WeakMap<object, ExpectedCanonicalForm>();

function expectedCanonicalForm<T extends string | readonly string[]>(
  comparator: { expected: unknown; normalize?: unknown },
  build: () => T,
): T {
  const cached = expectedCanonicalForms.get(comparator);
  if (
    cached &&
    cached.expected === comparator.expected &&
    cached.normalize === comparator.normalize
  ) {
    return cached.form as T;
  }
  const form = build();
  expectedCanonicalForms.set(comparator, {
    expected: comparator.expected,
    normalize: comparator.normalize,
    form,
  });
  return form;
}

function exactRunnerOutputMatches(actual: string, expected: RunnerJsonValue): boolean {
  const parsed = parseRunnerOutput(actual);
  return parsed.parsed
    ? runnerValueKey(parsed.value) === runnerValueKey(expected)
    : typeof expected === 'string' && parsed.value === expected;
}

function topologicalRunnerOutputMatches(
  actual: string,
  nodeCount: number,
  edges: ReadonlyArray<readonly [number, number]>,
): boolean {
  const parsed = parseRunnerOutput(actual);
  if (
    !parsed.parsed ||
    !Array.isArray(parsed.value) ||
    !Number.isSafeInteger(nodeCount) ||
    nodeCount < 0 ||
    parsed.value.length !== nodeCount
  ) {
    return false;
  }
  const positions = new Map<number, number>();
  for (const [index, value] of parsed.value.entries()) {
    if (
      typeof value !== 'number' ||
      !Number.isSafeInteger(value) ||
      value < 0 ||
      value >= nodeCount ||
      positions.has(value)
    ) {
      return false;
    }
    positions.set(value, index);
  }
  return edges.every(
    ([before, after]) =>
      Number.isSafeInteger(before) &&
      Number.isSafeInteger(after) &&
      before >= 0 &&
      after >= 0 &&
      before < nodeCount &&
      after < nodeCount &&
      positions.get(before)! < positions.get(after)!,
  );
}

/**
 * The two strings an "exact" mismatch report should diff, in the same shape the
 * judge compares: the program's result line (debug prints dropped) and the
 * expected value, both as compact JSON. Diffing raw stdout against the
 * pretty-printed expected value pointed at the first newline of every array.
 */
export function exactMismatchSides(
  actual: string,
  comparator: { expected: RunnerJsonValue; normalize?: unknown },
): { actual: string; expected: string } {
  const sorted = comparator.normalize === 'sort-inner';
  const shape = (value: RunnerJsonValue) => JSON.stringify(sorted ? sortInnerArrays(value) : value);
  const parsed = parseRunnerOutput(actual);
  if (!parsed.parsed) {
    return {
      actual: parsed.value,
      expected:
        typeof comparator.expected === 'string' ? comparator.expected : shape(comparator.expected),
    };
  }
  return { actual: shape(parsed.value), expected: shape(comparator.expected) };
}

/** Evaluate output only against an authored, build-validated comparator policy. */
export function runnerCaseOutputMatches(actual: string, runnerCase: RunnerCase): boolean {
  const comparator = runnerCase.comparator;
  switch (comparator.kind) {
    case 'exact': {
      if (comparator.normalize !== 'sort-inner') {
        return exactRunnerOutputMatches(actual, comparator.expected);
      }
      const parsed = parseRunnerOutput(actual);
      if (!parsed.parsed) return false;
      return (
        runnerValueKey(sortInnerArrays(parsed.value)) ===
        expectedCanonicalForm(comparator, () =>
          runnerValueKey(sortInnerArrays(comparator.expected)),
        )
      );
    }
    case 'unordered': {
      const parsed = parseRunnerOutput(actual);
      if (!parsed.parsed || !Array.isArray(parsed.value)) return false;
      const canonical =
        comparator.normalize === 'sort-inner'
          ? (element: RunnerJsonValue) => runnerValueKey(sortIfArray(element))
          : runnerValueKey;
      const actualItems = parsed.value.map(canonical).sort();
      const expectedItems = expectedCanonicalForm(comparator, () =>
        comparator.expected.map(canonical).sort(),
      );
      return (
        actualItems.length === expectedItems.length &&
        actualItems.every((value, index) => value === expectedItems[index])
      );
    }
    case 'one-of':
      return comparator.options.some((option) => exactRunnerOutputMatches(actual, option));
    case 'topological':
      return topologicalRunnerOutputMatches(actual, comparator.nodeCount, comparator.edges);
    case 'predicate': {
      const parsed = parseRunnerOutput(actual);
      if (comparator.predicate === 'truthy') return parsed.parsed && parsed.value === true;
      if (comparator.predicate === 'falsy') return parsed.parsed && parsed.value === false;
      // Weakest sound check: the program ran and printed a JSON value. Null,
      // scalars, and empty containers are all legitimate multi-valid answers.
      if (comparator.predicate === 'any-json') return parsed.parsed;
      if (!parsed.parsed) return parsed.value.length > 0;
      if (typeof parsed.value === 'string' || Array.isArray(parsed.value)) {
        return parsed.value.length > 0;
      }
      return (
        parsed.value !== null &&
        typeof parsed.value === 'object' &&
        Object.keys(parsed.value).length > 0
      );
    }
  }
}
