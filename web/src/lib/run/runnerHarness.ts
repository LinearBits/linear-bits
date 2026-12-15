/**
 * Public entry point for building a runnable program from learner code.
 *
 * The per-language builders live in ./harness; this module owns only the input
 * parsing/formatting helpers and the language dispatch.
 */

import { buildGoProgram, buildGoSuiteProgram } from './harness/go';
import { buildJavaProgram, buildJavaSuiteProgram, javaMainFirstSource } from './harness/java';
import { buildPythonProgram, buildPythonSuiteProgram } from './harness/python';
import { buildScriptProgram, buildScriptSuiteProgram } from './harness/script';
import { normalizeRunLang } from './runnerTypes';

export type { RunnableProgramResult } from './harness/types';
export { splitSuiteOutcomes, splitSuiteStdout, suiteCaseMarker } from './harness/suiteMarkers';
export { javaMainFirstSource };

import type { RunnableProgramResult } from './harness/types';

export function parseRunnableInput(
  value: string,
): { ok: true; value: unknown } | { ok: false; error: string } {
  const trimmed = value.trim();
  if (!trimmed) return { ok: true, value: null };
  try {
    return { ok: true, value: JSON.parse(trimmed) };
  } catch {
    return { ok: false, error: 'Enter valid JSON, such as {"nums":[2,7,11,15],"target":9}.' };
  }
}

export function formatRunnableInput(value: unknown): string {
  try {
    return JSON.stringify(value, null, 2) ?? '';
  } catch {
    return String(value ?? '');
  }
}

export function buildRunnableProgram(
  code: string,
  lang: string,
  input: unknown,
  slug?: string,
): RunnableProgramResult {
  const normalized = normalizeRunLang(lang);
  if (normalized === 'go') return buildGoProgram(code, input, slug);
  if (normalized === 'python') return buildPythonProgram(code, input, slug);
  if (normalized === 'java') return buildJavaProgram(code, input, slug);
  if (normalized === 'javascript' || normalized === 'typescript') {
    return buildScriptProgram(code, input, normalized, slug);
  }
  return {
    ok: false,
    error: `Automatic test harnesses are not available for ${normalized || lang}.`,
  };
}

/**
 * Build ONE program that executes every suite case (inputs baked in as
 * literals, stdin unused), printing marker lines around each case's stdout so
 * output can be re-attributed per case. Callers must fall back to per-case
 * builds when this returns ok: false or when the markers do not parse.
 */
export function buildRunnableSuiteProgram(
  code: string,
  lang: string,
  inputs: readonly unknown[],
  slug?: string,
): RunnableProgramResult {
  if (inputs.length === 0) return { ok: false, error: 'The suite has no runnable cases.' };
  const normalized = normalizeRunLang(lang);
  if (normalized === 'go') return buildGoSuiteProgram(code, inputs, slug);
  if (normalized === 'python') return buildPythonSuiteProgram(code, inputs, slug);
  if (normalized === 'java') return buildJavaSuiteProgram(code, inputs, slug);
  if (normalized === 'javascript' || normalized === 'typescript') {
    return buildScriptSuiteProgram(code, inputs, normalized, slug);
  }
  return {
    ok: false,
    error: `Automatic test harnesses are not available for ${normalized || lang}.`,
  };
}
