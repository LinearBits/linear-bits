/**
 * Marker protocol for suite programs: one compiled program runs every canonical
 * case and brackets each case's stdout between BEGIN/END marker lines so the
 * caller can re-attribute output per case. Any deviation from the strict
 * BEGIN 0, END 0, BEGIN 1, ... sequence (student-forged markers, panics that
 * cut the run short) makes parsing return null so callers fall back to
 * per-case runs instead of misattributing output.
 */

export const SUITE_MARKER_OPEN = '<<<LB_RUNNER_CASE:';
export const SUITE_MARKER_BEGIN_CLOSE = ':BEGIN>>>';
export const SUITE_MARKER_END_CLOSE = ':END>>>';
export const SUITE_MARKER_ERROR_CLOSE = ':ERROR>>>';

export interface SuiteCaseOutcome {
  stdout: string;
  crashed: boolean;
}

export function suiteCaseMarker(index: number, kind: 'BEGIN' | 'END' | 'ERROR'): string {
  const close =
    kind === 'BEGIN'
      ? SUITE_MARKER_BEGIN_CLOSE
      : kind === 'ERROR'
        ? SUITE_MARKER_ERROR_CLOSE
        : SUITE_MARKER_END_CLOSE;
  return `${SUITE_MARKER_OPEN}${index}${close}`;
}

/**
 * Split combined suite stdout into per-case outcomes, distinguishing normal
 * `:END>>>` completion from uncaught per-case exceptions (`:ERROR>>>`).
 * Text outside marker pairs (e.g. Go init prints) is ignored; returns null on
 * any marker irregularity so the caller can fall back to per-case execution.
 */
export function splitSuiteOutcomes(stdout: string, total: number): SuiteCaseOutcome[] | null {
  if (total <= 0) return null;
  const lines = stdout.replace(/\r\n/g, '\n').split('\n');
  const outcomes: SuiteCaseOutcome[] = [];
  let caseIndex = 0;
  let inCase = false;
  let current: string[] = [];
  for (const line of lines) {
    const trimmed = line.trim();
    if (trimmed.startsWith(SUITE_MARKER_OPEN)) {
      if (!inCase && trimmed === suiteCaseMarker(caseIndex, 'BEGIN') && caseIndex < total) {
        inCase = true;
        current = [];
        continue;
      }
      if (inCase && trimmed === suiteCaseMarker(caseIndex, 'END')) {
        outcomes.push({ stdout: current.join('\n'), crashed: false });
        inCase = false;
        caseIndex += 1;
        continue;
      }
      if (inCase && trimmed === suiteCaseMarker(caseIndex, 'ERROR')) {
        outcomes.push({ stdout: current.join('\n'), crashed: true });
        inCase = false;
        caseIndex += 1;
        continue;
      }
      return null;
    }
    if (inCase) current.push(line);
  }
  if (inCase || caseIndex !== total) return null;
  return outcomes;
}

/**
 * Split combined suite stdout into one output string per case when every case
 * completed without an uncaught exception. Returns null on any marker
 * irregularity or `:ERROR>>>` marker so reference-solution callers fail fast.
 */
export function splitSuiteStdout(stdout: string, total: number): string[] | null {
  const outcomes = splitSuiteOutcomes(stdout, total);
  if (!outcomes || outcomes.some((outcome) => outcome.crashed)) return null;
  return outcomes.map((outcome) => outcome.stdout);
}
