/**
 * Performance Lab ("Is it fast enough?").
 *
 * buildPerfLabProgram instruments the learner's entry function so that its
 * first call times the function on generated inputs of growing size, inside
 * the same program run, before the example call proceeds normally.
 * parsePerfLabOutput reads the marker lines back; fitGrowth names the growth
 * class in the vocabulary of lib/codeanalysis/growth.
 */
import { inputArgs } from '../harness/callables';
import type { RunnableProgram } from '../harness/types';
import { buildRunnableProgram } from '../runnerHarness';
import { normalizeRunLang } from '../runnerTypes';
import { instrumentJava } from './javaLab';
import { jsonShape, scalesWithN } from './ladder';
import { instrumentPython } from './pythonLab';
import { instrumentScript } from './scriptLab';
import { escapeRegExp } from './source';
import type { PerfLabBuild } from './types';

export type { GrowthFit, PerfLabBuild, PerfLabOutput, PerfSample } from './types';
export { parsePerfLabOutput } from './parse';
export { fitGrowth } from './fit';

const SUPPORTED = new Set(['java', 'python', 'javascript', 'typescript']);

/** The hosted runner rejects sources over 64 KiB; leave headroom for its envelope. */
const MAX_SOURCE_BYTES = 60_000;

const SINGLE_CALL_REASON =
  'The performance lab times a single function call, so class-based APIs and custom main programs are not supported yet.';
const NOTHING_GROWS_REASON =
  'None of this problem’s inputs grow with n, so there is nothing to time.';
const NODES_REASON = 'The performance lab cannot generate linked lists or trees yet.';
const NODE_COUNT_REASON = 'Inputs tied to a fixed node count can’t be grown yet.';

/** Scalars that usually count the nodes (or slots) an edge list points into. */
const COUNT_NAME =
  /^(?:[nNmV]|num_?[A-Za-z]\w*|nodes|vertices|length|count|\w+(?:Nodes|Vertices|Count|Courses|Cities))$/;

export function perfLabSupports(lang: string): boolean {
  return SUPPORTED.has(normalizeRunLang(lang));
}

function isOperationsInput(input: unknown): boolean {
  if (input == null || typeof input !== 'object' || Array.isArray(input)) return false;
  return Object.keys(input).some((key) => /^(?:ops|operations|commands)$/i.test(key));
}

/** The harness reached the plain "call the entry with the example's arguments" path. */
function isSingleCall(lang: string, program: RunnableProgram): boolean {
  const entry = program.entrypoint;
  if (lang === 'java') {
    return (
      /^[A-Za-z_$][\w$]*$/.test(entry) &&
      entry !== 'main' &&
      program.harness.includes(`.${entry}(__runnerArg0`)
    );
  }
  if (lang === 'python') {
    const match = /^(?:([A-Za-z_]\w*)\.)?([A-Za-z_]\w*)$/.exec(entry);
    if (!match) return false;
    const target = match[1] ? `${match[1]}().${match[2]}` : match[2]!;
    return (
      program.harness.includes(`__runner_result = ${target}(*__runner_values)`) &&
      program.harness.includes(
        '__runner_values = [__runner_convert(value, hint, name) for value, hint, name in zip(',
      )
    );
  }
  return /^(?:[A-Za-z_$][\w$]*\.)?[A-Za-z_$][\w$]*$/.test(entry);
}

/**
 * An edge list (rows of [u, v] or [u, v, w]) whose endpoints all fall within an
 * integer parameter, as in Course Schedule or Network Delay Time: grown rows
 * would point past that count, which stays the example's. A count-like name
 * (`n`, `numCourses`) may bound the endpoints inclusively (1-based ids). Any
 * other integer must exceed every endpoint, and every row must join two
 * different values: a row like Flood Fill's `[1, 1, 1]` or Maximum Units'
 * `[2, 2]` is a cell or a measurement, not an edge.
 */
function tiedToNodeCount(
  params: readonly string[],
  exampleInput: unknown,
  scaled: readonly string[],
): boolean {
  const examples = inputArgs(exampleInput, params);
  const counts = params.flatMap((name, index) => {
    const value = examples[index];
    return Number.isInteger(value) && (value as number) >= 1
      ? [{ count: value as number, named: COUNT_NAME.test(name) }]
      : [];
  });
  if (counts.length === 0) return false;
  return params.some((name, index) => {
    const value = examples[index];
    if (!scaled.includes(name) || jsonShape(value) !== 'grid') return false;
    const rows = value as unknown[][];
    if (rows[0]!.length < 2 || rows[0]!.length > 3) return false;
    const ends = rows.flatMap((row) => row.slice(0, 2));
    if (!ends.every((end) => Number.isInteger(end) && (end as number) >= 0)) return false;
    const top = Math.max(...(ends as number[]));
    const edges = rows.every((row) => row[0] !== row[1]);
    return counts.some(({ count, named }) => (named ? top <= count : edges && top < count));
  });
}

/** Argument count of the harness's call to the Java entry, when it can be read. */
function javaCallArity(harness: string, entry: string): number | null {
  const call = new RegExp(`\\.${escapeRegExp(entry)}\\(((?:\\s*__runnerArg\\d+\\s*,?)*)\\)`).exec(
    harness,
  );
  return call ? (call[1]!.match(/__runnerArg\d+/g) ?? []).length : null;
}

/** Per-build marker token: learner output cannot guess it, so it cannot pass for lab output. */
function labToken(): string {
  const bytes = new Uint8Array(8);
  globalThis.crypto.getRandomValues(bytes);
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

function scaledByExample(params: readonly string[], exampleInput: unknown): string[] {
  const examples = inputArgs(exampleInput, params);
  return params.filter((_, index) => scalesWithN(jsonShape(examples[index])));
}

function pythonNodeParams(code: string, params: readonly string[], hints: readonly string[]) {
  const classes = [...code.matchAll(/^class\s+([A-Za-z_]\w*)/gm)].map((match) => match[1]!);
  const nodeClass = classes.some((name) => /Node$/.test(name));
  return params.some((name, index) => {
    const hint = hints[index] ?? '';
    if (/Node\b/.test(hint)) return true;
    if (hint && classes.some((cls) => new RegExp(`\\b${cls}\\b`).test(hint))) return true;
    return (
      !hint && nodeClass && /^(?:root|tree|head|l1|l2|p|q|src|source|list1|list2|node)$/i.test(name)
    );
  });
}

export function buildPerfLabProgram(
  code: string,
  lang: string,
  exampleInput: unknown,
  slug?: string,
): PerfLabBuild {
  const normalized = normalizeRunLang(lang);
  if (!SUPPORTED.has(normalized)) {
    return {
      ok: false,
      reason: 'The performance lab supports Java, Python, JavaScript, and TypeScript.',
    };
  }
  if (isOperationsInput(exampleInput)) return { ok: false, reason: SINGLE_CALL_REASON };
  const base = buildRunnableProgram(code, normalized, exampleInput, slug);
  if (!base.ok) return { ok: false, reason: base.error };
  const entrypoint = base.program.entrypoint;
  if (!isSingleCall(normalized, base.program)) return { ok: false, reason: SINGLE_CALL_REASON };

  const token = labToken();
  let instrumented: string;
  let params: string[];
  let scaled: string[];
  if (normalized === 'java') {
    const arity = javaCallArity(base.program.harness, entrypoint);
    const result = instrumentJava(code, entrypoint, exampleInput, token, arity);
    if (!result.ok) return result;
    instrumented = result.code;
    params = result.params;
    scaled = result.scaled;
  } else if (normalized === 'python') {
    const result = instrumentPython(code, entrypoint, token);
    if (!result.ok) return result;
    if (pythonNodeParams(code, result.params, result.hints)) {
      return { ok: false, reason: NODES_REASON };
    }
    instrumented = result.code;
    params = result.params;
    scaled = scaledByExample(result.params, exampleInput);
  } else {
    const result = instrumentScript(
      code,
      normalized as 'javascript' | 'typescript',
      entrypoint,
      token,
    );
    if (!result.ok) return result;
    instrumented = result.code;
    params = result.params;
    scaled = scaledByExample(result.params, exampleInput);
  }
  if (scaled.length === 0) return { ok: false, reason: NOTHING_GROWS_REASON };
  if (tiedToNodeCount(params, exampleInput, scaled)) {
    return { ok: false, reason: NODE_COUNT_REASON };
  }

  const program = buildRunnableProgram(instrumented, normalized, exampleInput, slug);
  if (!program.ok) return { ok: false, reason: program.error };
  if (program.program.entrypoint !== entrypoint || !isSingleCall(normalized, program.program)) {
    return {
      ok: false,
      reason:
        'The performance lab changed which function would run, so it cannot time this solution.',
    };
  }
  if (new TextEncoder().encode(program.program.source).length > MAX_SOURCE_BYTES) {
    return { ok: false, reason: 'This solution is too large to run in the performance lab.' };
  }
  return {
    ok: true,
    source: program.program.source,
    stdin: program.program.stdin,
    entrypoint,
    scaled,
  };
}
