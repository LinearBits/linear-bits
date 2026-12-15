/**
 * Compiler diagnostics name lines in the *assembled* program, not the editor.
 *
 * Every harness prepends a package clause, imports and (per problem) helper type
 * declarations before the learner's body, so "main.go:47:2: undefined: total"
 * points at a line the learner cannot find — and the offset differs per problem.
 * Rather than mirror each harness's prefix arithmetic, align the two texts: the
 * body is copied into the program verbatim, so locating it yields the exact shift.
 */

/** Draft lines shorter than this are too generic ("}", ")") to anchor an alignment. */
const MIN_ANCHOR_LENGTH = 4;
/** How many following lines must also line up before an anchor is trusted. */
const CONFIRM_LINES = 3;

function firstAnchorIndex(lines: string[]): number {
  return lines.findIndex((line) => {
    const trimmed = line.trim();
    return trimmed.length >= MIN_ANCHOR_LENGTH && !trimmed.startsWith('package ');
  });
}

/**
 * Lines the assembled `source` sits ahead of `draft`, or 0 when the draft cannot
 * be located (a failed alignment must never invent a line number).
 */
export function programLineOffset(source: string, draft: string): number {
  const draftLines = draft.split('\n');
  const anchor = firstAnchorIndex(draftLines);
  if (anchor < 0) return 0;
  const sourceLines = source.split('\n');
  const anchorText = draftLines[anchor]!.trim();
  for (let index = 0; index < sourceLines.length; index += 1) {
    if (sourceLines[index]!.trim() !== anchorText) continue;
    let confirmed = true;
    for (let step = 1; step <= CONFIRM_LINES; step += 1) {
      const draftLine = draftLines[anchor + step];
      if (draftLine === undefined) break;
      if (sourceLines[index + step]?.trim() !== draftLine.trim()) {
        confirmed = false;
        break;
      }
    }
    if (confirmed) return Math.max(0, index - anchor);
  }
  return 0;
}

/** `File "main.py", line 12` — checked first so the generic rule cannot double-rewrite it. */
const PYTHON_FILE_LINE = /(File "[^"]+\.py", line )(\d+)/g;
/** `main.ts(12,5): error TS2345` */
const TS_FILE_LINE = /([\w$.-]+\.ts)\((\d+),/g;
/** `main.go:12:2:`, `./main.go:12:`, `Main.java:12:` */
const FILE_LINE = /([\w$.-]+\.(?:go|java|py|ts)):(\d+)/g;

function shift(line: string, offset: number): string {
  return String(Math.max(1, Number(line) - offset));
}

/** Rewrite every diagnostic line number in `text` into editor coordinates. */
export function remapCompilerLines(text: string, offset: number): string {
  if (offset <= 0 || !text) return text;
  return text
    .replace(
      PYTHON_FILE_LINE,
      (_match, head: string, line: string) => `${head}${shift(line, offset)}`,
    )
    .replace(
      TS_FILE_LINE,
      (_match, file: string, line: string) => `${file}(${shift(line, offset)},`,
    )
    .replace(FILE_LINE, (_match, file: string, line: string) => `${file}:${shift(line, offset)}`);
}

/**
 * Editor line of the first diagnostic in `text`, for a jump-to-line affordance.
 * `text` must already be remapped.
 */
export function firstDiagnosticLine(text: string): number | null {
  for (const pattern of [PYTHON_FILE_LINE, TS_FILE_LINE, FILE_LINE]) {
    pattern.lastIndex = 0;
    const match = pattern.exec(text);
    const line = Number(match?.[2] ?? NaN);
    if (Number.isFinite(line) && line > 0) return line;
  }
  return null;
}
