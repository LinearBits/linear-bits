import type { RunnerCase } from '@/core/types';

const PREDICATES = new Set(['truthy', 'falsy', 'non-empty', 'any-json']);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function hasOnlyKeys(value: Record<string, unknown>, allowed: readonly string[]): boolean {
  return Object.keys(value).every((key) => allowed.includes(key));
}

function jsonValueError(
  value: unknown,
  path: string,
  ancestors = new Set<object>(),
): string | null {
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return null;
  if (typeof value === 'number') return Number.isFinite(value) ? null : `${path} must be finite`;
  if (typeof value !== 'object') return `${path} is not JSON-serializable`;
  if (ancestors.has(value)) return `${path} contains a cycle`;

  ancestors.add(value);
  if (Array.isArray(value)) {
    for (let index = 0; index < value.length; index += 1) {
      const issue = jsonValueError(value[index], `${path}[${index}]`, ancestors);
      if (issue) return issue;
    }
  } else {
    const prototype = Object.getPrototypeOf(value);
    if (prototype !== Object.prototype && prototype !== null) {
      return `${path} must use a plain object`;
    }
    for (const [key, entry] of Object.entries(value)) {
      const issue = jsonValueError(entry, `${path}.${key}`, ancestors);
      if (issue) return issue;
    }
  }
  ancestors.delete(value);
  return null;
}

export function validateRunnerCases(inputIds: readonly string[], runnerCases: unknown): string[] {
  if (runnerCases === undefined) return [];
  if (!Array.isArray(runnerCases)) return ['runnerCases must be an array'];

  const errors: string[] = [];
  const inputCounts = new Map<string, number>();
  for (const inputId of inputIds) inputCounts.set(inputId, (inputCounts.get(inputId) ?? 0) + 1);
  const caseIds = new Set<string>();
  const mappedInputs = new Set<string>();

  runnerCases.forEach((rawCase, index) => {
    const path = `runnerCases[${index}]`;
    if (!isRecord(rawCase) || !hasOnlyKeys(rawCase, ['id', 'inputId', 'comparator'])) {
      errors.push(`${path} must contain only id, inputId, and comparator`);
      return;
    }

    const id = rawCase.id;
    if (typeof id !== 'string' || !id.trim()) errors.push(`${path}.id must be non-empty`);
    else if (caseIds.has(id)) errors.push(`${path}.id duplicates ${JSON.stringify(id)}`);
    else caseIds.add(id);

    const inputId = rawCase.inputId;
    if (typeof inputId !== 'string' || !inputId.trim()) {
      errors.push(`${path}.inputId must be non-empty`);
    } else {
      const matches = inputCounts.get(inputId) ?? 0;
      if (matches !== 1) {
        errors.push(`${path}.inputId must match exactly one plugin input; found ${matches}`);
      }
      if (mappedInputs.has(inputId)) {
        errors.push(`${path}.inputId duplicates the runner mapping for ${JSON.stringify(inputId)}`);
      } else {
        mappedInputs.add(inputId);
      }
    }

    const comparator = rawCase.comparator;
    if (!isRecord(comparator) || typeof comparator.kind !== 'string') {
      errors.push(`${path}.comparator must be an object with a kind`);
      return;
    }

    if (comparator.kind === 'exact' || comparator.kind === 'unordered') {
      if (
        !hasOnlyKeys(comparator, ['kind', 'expected', 'normalize']) ||
        !('expected' in comparator)
      ) {
        errors.push(`${path}.comparator has an invalid ${comparator.kind} shape`);
        return;
      }
      if ('normalize' in comparator && comparator.normalize !== 'sort-inner') {
        errors.push(`${path}.comparator.normalize must be 'sort-inner' when present`);
        return;
      }
      if (comparator.kind === 'unordered' && !Array.isArray(comparator.expected)) {
        errors.push(`${path}.comparator.expected must be an array for unordered matching`);
        return;
      }
      // Inner-sorting a non-array expectation is meaningless — reject rather
      // than let a misclassified problem sail through as a silent no-op.
      if ('normalize' in comparator && !Array.isArray(comparator.expected)) {
        errors.push(`${path}.comparator.expected must be an array when normalize is set`);
        return;
      }
      const issue = jsonValueError(comparator.expected, `${path}.comparator.expected`);
      if (issue) errors.push(issue);
      return;
    }

    if (comparator.kind === 'one-of') {
      if (
        !hasOnlyKeys(comparator, ['kind', 'options']) ||
        !Array.isArray(comparator.options) ||
        comparator.options.length === 0
      ) {
        errors.push(`${path}.comparator.options must be a non-empty array for one-of matching`);
        return;
      }
      const issue = jsonValueError(comparator.options, `${path}.comparator.options`);
      if (issue) errors.push(issue);
      return;
    }

    if (comparator.kind === 'topological') {
      const nodeCount = comparator.nodeCount;
      if (
        !hasOnlyKeys(comparator, ['edges', 'kind', 'nodeCount']) ||
        typeof nodeCount !== 'number' ||
        !Number.isSafeInteger(nodeCount) ||
        nodeCount < 0 ||
        !Array.isArray(comparator.edges) ||
        comparator.edges.some(
          (edge) =>
            !Array.isArray(edge) ||
            edge.length !== 2 ||
            edge.some(
              (node) =>
                typeof node !== 'number' ||
                !Number.isSafeInteger(node) ||
                node < 0 ||
                node >= nodeCount,
            ),
        )
      ) {
        errors.push(`${path}.comparator has an invalid topological shape`);
      }
      return;
    }

    if (comparator.kind === 'predicate') {
      if (
        !hasOnlyKeys(comparator, ['kind', 'predicate']) ||
        typeof comparator.predicate !== 'string' ||
        !PREDICATES.has(comparator.predicate)
      ) {
        errors.push(`${path}.comparator has an unsupported predicate shape`);
      }
      return;
    }

    errors.push(`${path}.comparator.kind is unsupported: ${JSON.stringify(comparator.kind)}`);
  });

  return errors;
}

/**
 * Prove the oracle artifact reached the generated module consumed by Run Studio.
 * The source artifact lives in packages/anim-animations, while the app reads the
 * copied cases from src/content/_generated/problemBriefs.ts. Validating either file alone can
 * therefore leave every build green while the browser grades stale cases.
 */
export function validateRunnerCasePropagation(
  generated: Readonly<Record<string, readonly RunnerCase[]>>,
  appBriefs: Readonly<Record<string, { runnerCases?: readonly RunnerCase[] }>>,
): string[] {
  const errors: string[] = [];
  for (const [id, cases] of Object.entries(generated)) {
    const appCases = appBriefs[id]?.runnerCases;
    if (!appCases) {
      errors.push(`${id}: generated runner cases are missing from app-read problem briefs`);
      continue;
    }
    if (JSON.stringify(appCases) !== JSON.stringify(cases)) {
      errors.push(`${id}: app-read problem briefs contain stale runner cases`);
    }
  }
  return errors;
}

export function assertValidRunnerCases(
  pluginId: string,
  inputIds: readonly string[],
  runnerCases: RunnerCase[] | undefined,
): void {
  const errors = validateRunnerCases(inputIds, runnerCases);
  if (errors.length === 0) return;
  throw new Error(`Invalid runnerCases for ${pluginId}:\n- ${errors.join('\n- ')}`);
}
