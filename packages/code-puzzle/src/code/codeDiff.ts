import { diffArrays } from 'diff';

/**
 * Normalize a line for comparison. Drops a trailing `\r` (so CRLF vs LF never differs) and,
 * when `ignoreWhitespace` is true (the default), also trims leading/trailing whitespace so
 * indentation and tab-vs-space differences don't register as changes. Pass `false` for a
 * whitespace-sensitive comparison.
 */
export function normLine(line: string, ignoreWhitespace = true): string {
  const withoutCr = line.endsWith('\r') ? line.slice(0, -1) : line;
  return ignoreWhitespace ? withoutCr.trim() : withoutCr;
}

export function linesWithoutTrailingBlanks(source: string): string[] {
  const lines = source.split('\n');
  let end = lines.length;
  // Trailing blank lines at end-of-file are always noise, regardless of whitespace mode.
  while (end > 0 && normLine(lines[end - 1] ?? '', true) === '') end--;
  return lines.slice(0, end);
}

/**
 * Similarity score 0–100 based on aligned matching lines. Blank lines are skipped on both
 * sides, so a complete recall that omits a blank line still scores 100.
 */
export function matchScore(reference: string, draft: string, ignoreWhitespace = true): number {
  const contentNorm = (source: string) =>
    linesWithoutTrailingBlanks(source)
      .filter((l) => normLine(l) !== '')
      .map((l) => normLine(l, ignoreWhitespace));
  const refNorm = contentNorm(reference);
  const draftNorm = contentNorm(draft);
  const changes = diffArrays(refNorm, draftNorm);
  const max = Math.max(refNorm.length, draftNorm.length);
  if (max === 0) return 100;

  let match = 0;
  for (const change of changes) {
    if (!change.added && !change.removed) match += change.value.length;
  }
  // Floor so 199 of 200 lines never reads as a "100% match".
  if (match <= 0) return 0;
  if (match >= max) return 100;
  return Math.min(99, Math.floor((match / max) * 100));
}
