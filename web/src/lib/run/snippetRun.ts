/**
 * Prepare learner snippets for execution. Complete programs run as written;
 * Go/Java solution helpers (no entrypoint) get the shared Run Studio harness.
 */

import { buildRunnableProgram, javaMainFirstSource, parseRunnableInput } from './runnerHarness';
import { normalizeRunLang } from './runnerTypes';

/**
 * True when the draft is a solution helper (no program entrypoint) and the shared
 * Run Studio harness should wrap it before execution.
 */
export function snippetUsesHarness(code: string, lang?: string): boolean {
  const normalized = normalizeRunLang(lang);
  if (normalized === 'go') return !/func\s+main\s*\(/.test(code);
  if (normalized === 'java') return !code.includes('static void main');
  return false;
}

export type PreparedSnippetRun =
  | { ok: true; code: string; stdin: string; harnessed: boolean; entrypoint?: string }
  | { ok: false; error: string };

/**
 * Build the source/stdin pair handed to the engine. Complete programs (with
 * func main / static void main) run verbatim; solution helpers get the same
 * hidden harness the problem Run Studio uses, with stdin parsed as JSON args.
 */
export function prepareSnippetRun(code: string, lang: string, stdin: string): PreparedSnippetRun {
  if (!snippetUsesHarness(code, lang)) {
    return {
      ok: true,
      code: normalizeRunLang(lang) === 'java' ? javaMainFirstSource(code) : code,
      stdin,
      harnessed: false,
    };
  }
  const parsed = parseRunnableInput(stdin);
  if (!parsed.ok) return { ok: false, error: parsed.error };
  const built = buildRunnableProgram(code, lang, parsed.value);
  if (!built.ok) return { ok: false, error: built.error };
  return {
    ok: true,
    code: built.program.source,
    stdin: built.program.stdin,
    harnessed: true,
    entrypoint: built.program.entrypoint,
  };
}
