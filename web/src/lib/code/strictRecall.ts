import { linesWithoutTrailingBlanks, normLine } from './codeDiff';

/** Non-blank normalized lines: blank lines never count as a recall mistake on either side. */
function contentLines(source: string, ignoreWhitespace: boolean): string[] {
  return linesWithoutTrailingBlanks(source)
    .filter((l) => normLine(l) !== '')
    .map((l) => normLine(l, ignoreWhitespace));
}

const OPEN_FOR_CLOSE: Record<string, string> = {
  ')': '(',
  ']': '[',
  '}': '{',
};

function hasUnclosedDelimiter(prefix: string, closer: string): boolean {
  const opener = OPEN_FOR_CLOSE[closer];
  if (opener) {
    let depth = 0;
    for (let i = 0; i < prefix.length; i++) {
      const ch = prefix[i];
      if (ch === '\\') {
        i += 1;
        continue;
      }
      if (ch === opener) depth += 1;
      else if (ch === closer) depth -= 1;
    }
    return depth > 0;
  }
  if (closer === '"' || closer === "'" || closer === '`') {
    let count = 0;
    for (let i = 0; i < prefix.length; i++) {
      if (prefix[i] === '\\' && closer !== '`') {
        i += 1;
        continue;
      }
      if (prefix[i] === closer) count += 1;
    }
    return count % 2 === 1;
  }
  return false;
}

function matchesWithAutoPairedTail(refLine: string, draftLine: string): boolean {
  let cur = draftLine;
  while (!refLine.startsWith(cur) && cur.length > 0) {
    const closer = cur[cur.length - 1]!;
    const prefix = cur.slice(0, -1);
    if (!hasUnclosedDelimiter(prefix, closer)) return false;
    cur = prefix;
  }
  return refLine.startsWith(cur);
}

/**
 * Strict line-by-line recall: reset to `resetTo` (empty by default) on any mistake. Blank
 * lines are skipped on both sides, matching the next-line hint (which skips blank reference
 * lines), so typing the hinted line without the blank above it is not a mistake. With
 * `ignoreWhitespace` false, indentation counts too, matching the whitespace-sensitive score.
 */
export function strictRecallDraft(
  reference: string,
  draft: string,
  resetTo = '',
  ignoreWhitespace = true,
): string {
  if (draft === resetTo) return draft;

  const refLines = contentLines(reference, ignoreWhitespace);
  const draftLines = contentLines(draft, ignoreWhitespace);

  if (draftLines.length > refLines.length) return resetTo;

  for (let i = 0; i < draftLines.length; i++) {
    const d = draftLines[i] ?? '';
    const r = refLines[i] ?? '';
    if (i < draftLines.length - 1) {
      if (d !== r) return resetTo;
    } else if (!matchesWithAutoPairedTail(r, d)) {
      return resetTo;
    }
  }

  return draft;
}
