/** Entry-point discovery scoring and input-to-parameter binding, shared by every language. */

import type { Callable } from './types';

const INPUT_ALIASES: Readonly<Record<string, readonly string[]>> = {
  nums: ['values', 'array', 'arr'],
  values: ['nums', 'array', 'arr'],
  arr: ['values', 'nums', 'array'],
  array: ['values', 'nums', 'arr'],
  target: ['t', 'value', 'goal'],
  t: ['target'],
  src: ['source', 'start'],
  source: ['src', 'start'],
  start: ['src', 'source'],
  // Keep graph destination aliases off `target` so a twoSum-style `target` field
  // is never stolen when both `dst` and `target` appear in the same input object.
  dst: ['dest', 'destination'],
  dest: ['dst', 'destination'],
  destination: ['dst', 'dest'],
  v: ['vertex', 'node', 'query'],
  n: ['amount', 'count', 'size'],
  k: ['size', 'count'],
  capacity: ['cap', 'size'],
  cap: ['capacity', 'size'],
  s: ['text', 'string', 'word'],
  text: ['s', 'string', 'word'],
  head: ['values', 'vals', 'list', 'nodes'],
  root: ['tree', 'values', 'nodes'],
  matrix: ['grid', 'board'],
  grid: ['matrix', 'board'],
  timestamp: ['ts', 'time'],
  ts: ['timestamp', 'time'],
  message: ['msg', 'text'],
  msg: ['message', 'text'],
  first: ['p', 'a'],
  second: ['q', 'b'],
  p: ['first', 'a'],
  q: ['second', 'b'],
};

export function splitTopLevel(value: string): string[] {
  const parts: string[] = [];
  let start = 0;
  let round = 0;
  let square = 0;
  let curly = 0;
  let angle = 0;
  /** Open quote character, or '' outside a literal. */
  let quote = '';
  for (let index = 0; index < value.length; index += 1) {
    const char = value[index];
    // Commas and brackets inside a string or char literal are data, not syntax:
    // splitting on them turned `f("a,b")` into two bogus arguments and left the
    // bracket counters permanently unbalanced for everything after it.
    if (quote) {
      if (char === '\\') index += 1;
      else if (char === quote) quote = '';
      continue;
    }
    if (char === '"' || char === "'" || char === '`') {
      quote = char;
      continue;
    }
    if (char === '(') round += 1;
    else if (char === ')') round = Math.max(0, round - 1);
    else if (char === '[') square += 1;
    else if (char === ']') square = Math.max(0, square - 1);
    else if (char === '{') curly += 1;
    else if (char === '}') curly = Math.max(0, curly - 1);
    // Skip Go channel arrows (`<-chan`, `chan<-`) so generics nesting still works for Java/TS.
    else if (char === '<' && value[index + 1] !== '-') angle += 1;
    else if (char === '>' && value[index - 1] !== '-') angle = Math.max(0, angle - 1);
    else if (char === ',' && round === 0 && square === 0 && curly === 0 && angle === 0) {
      parts.push(value.slice(start, index).trim());
      start = index + 1;
    }
  }
  parts.push(value.slice(start).trim());
  return parts.filter(Boolean);
}

/**
 * Exactly one entry per parameter, truncating extras and padding gaps with
 * `undefined`. Callers zip the result against the parameter list to emit a call,
 * so a short array emits a call with too few arguments — which fails to compile
 * in the typed languages instead of merely binding an undefined value. Each
 * language emitter renders a missing entry as that type's zero value.
 */
function toArity(values: readonly unknown[], names: readonly string[]): unknown[] {
  return names.map((_, index) => values[index]);
}

export function inputArgs(input: unknown, names: readonly string[]): unknown[] {
  if (names.length === 0) return [];
  // A scalar fills only the first parameter; the rest have no value to bind.
  if (input == null || typeof input !== 'object') return toArity([input], names);
  // A single parameter takes the whole array; several spread across them.
  if (Array.isArray(input)) return names.length === 1 ? [input] : toArity(input, names);

  const record = input as Record<string, unknown>;
  const entries = Object.entries(record);
  const positionalEntries = entries.filter(
    ([key]) =>
      !['kind', 'op', 'name', 'method', 'command', 'ops', 'operations'].includes(key.toLowerCase()),
  );
  const used = new Set<string>();
  // Pass 1: exact key matches only (never reuse a key across params).
  const resolved: unknown[] = names.map((name) => {
    const lowered = name.toLowerCase();
    const exact = entries.find(([key]) => key.toLowerCase() === lowered && !used.has(key));
    if (!exact) return undefined;
    used.add(exact[0]);
    return exact[1];
  });
  // Pass 2: aliases, then positional leftovers for still-unresolved params.
  return names.map((name, index) => {
    if (resolved[index] !== undefined) return resolved[index];
    const lowered = name.toLowerCase();
    const alias = INPUT_ALIASES[lowered]
      ?.map((candidate) =>
        entries.find(([key]) => key.toLowerCase() === candidate && !used.has(key)),
      )
      .find(Boolean);
    if (alias) {
      used.add(alias[0]);
      return alias[1];
    }
    const positional =
      positionalEntries.find(([key]) => !used.has(key)) ?? positionalEntries[index];
    if (positional && !used.has(positional[0])) used.add(positional[0]);
    return positional?.[1];
  });
}

export function callableScore(callable: Callable, input: unknown): number {
  const inputKeys =
    input != null && typeof input === 'object' && !Array.isArray(input)
      ? Object.keys(input as Record<string, unknown>).map((key) => key.toLowerCase())
      : [];
  let score = callable.params.length === inputKeys.length ? 2 : 0;
  for (const param of callable.params) {
    const lowered = param.toLowerCase();
    if (inputKeys.includes(lowered)) score += 6;
    else if (INPUT_ALIASES[lowered]?.some((alias) => inputKeys.includes(alias))) score += 3;
  }
  if (
    /^(solve|solution|search|run|calculate|compute|find|is|has|can|get|max|min|count|three|level|left|clean)/i.test(
      callable.name,
    )
  ) {
    score += 2;
  }
  if (/^(main|init|helper|dfs|bt|swap|sift|test|valid|copy)/i.test(callable.name)) score -= 8;
  if (
    'owner' in callable &&
    callable.owner &&
    !/^(?:Solution|Codec)$/.test(String(callable.owner))
  ) {
    score -= 3;
  }
  callable.params.forEach((param, index) => {
    if (/^(?:out|memo|visited|result|res)$/i.test(param)) score -= 6;
    if (/\*$/.test(callable.paramTypes[index] ?? '') && /^(?:out|result|res)$/i.test(param)) {
      score -= 4;
    }
    // A pointer-to-scalar parameter is an accumulator out-param: recursion
    // helpers carry them (subsetComponentDfs's `total *int64`), entry points
    // do not — and such helpers often share the slug's name tokens.
    if (
      /^\*(?:u?int(?:8|16|32|64)?|float(?:32|64))$/.test((callable.paramTypes[index] ?? '').trim())
    ) {
      score -= 6;
    }
  });
  return score;
}

/**
 * Count problem-slug tokens present in a callable name (camelCase/underscore
 * aware). Used STRICTLY as a tie-breaker when two candidates score equally,
 * e.g. getHeight vs getDiameter for prep-trees-nary-tree-diameter.
 */
export function slugAffinity(name: string, slug: string | undefined): number {
  if (!slug) return 0;
  const nameTokens = new Set(
    name
      .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter(Boolean),
  );
  const slugTokens = new Set(
    slug
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter(Boolean),
  );
  let matches = 0;
  for (const token of slugTokens) if (nameTokens.has(token)) matches += 1;
  return matches;
}

export function explicitSlugCallableScore(name: string, slug: string | undefined): number {
  const problem = slug?.trim().toLowerCase() ?? '';
  const callable = normalizedOperationName(name);
  if (
    problem === 'imp-23-detect-cycle' &&
    callable.endsWith('directed') &&
    !callable.endsWith('undirected')
  )
    return 20;
  if (problem === 'imp-22-find-degree-of-vertex' && callable.includes('undirected')) return 20;
  return 0;
}

export function bestCallable(
  callables: Callable[],
  input: unknown,
  slug?: string,
): Callable | null {
  // Slug affinity is a bounded score term, not just a tie-breaker: a helper
  // with a bonus-prefixed name (isValid) must not outrank the function named
  // after the problem itself (removeInvalidParentheses).
  const rank = (callable: Callable) =>
    callableScore(callable, input) +
    Math.min(slugAffinity(callable.name, slug), 3) * 3 +
    explicitSlugCallableScore(callable.name, slug);
  return (
    [...callables]
      .filter((callable) => callable.name !== 'main')
      .sort((a, b) => rank(b) - rank(a))[0] ?? null
  );
}

/**
 * Empty stdin parses as null. Calling a multi-param helper with null binds
 * null/undefined args and surfaces as a runtime NPE / panic — reject upfront.
 * Zero-arg helpers stay allowed with empty input.
 */
export function missingHarnessArgsError(params: readonly string[], input: unknown): string | null {
  if (params.length === 0 || input != null) return null;
  return 'Enter function arguments as JSON, such as {"numbers":[2,7,11,15],"target":9}.';
}

export function normalizedOperationName(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]/g, '');
}
