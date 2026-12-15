import { diffChars } from 'diff';

/** Line-level diff between the learner's draft and the reference solution. */

type LineDiffMark = 'same' | 'added' | 'removed';

interface LineDiffRow {
  mark: LineDiffMark;
  text: string;
  /** 1-based line number in the draft (added/same) or reference (removed). */
  line: number;
}

export interface LineDiffResult {
  rows: LineDiffRow[];
  addedLines: number;
  removedLines: number;
  /** 1-based draft line numbers that differ from the reference. */
  draftChanged: Set<number>;
  identical: boolean;
}

export const MAX_DIFF_LINES = 600;

export interface LineDiffOptions {
  /**
   * Drop formatting spaces before comparing. A missing or extra space is not a change,
   * except inside quotes. Defaults to true. Indentation is ignored either way.
   */
  ignoreSpaces?: boolean;
  /**
   * A missing or extra line break is not a change. Blank lines drop out, and code
   * split across lines matches the same code on one line. Defaults to true.
   */
  ignoreNewlines?: boolean;
}

/**
 * Drop spaces and tabs that are not inside a quote. A missing space in
 * `"a b"` still counts; a missing space around `:=`, `==`, or a comma does not.
 * Line comments are formatting too, so their spaces drop as well.
 */
function stripSpacesOutsideStrings(line: string): string {
  let out = '';
  let i = 0;
  while (i < line.length) {
    const ch = line[i]!;
    if (ch === ' ' || ch === '\t') {
      i += 1;
      continue;
    }
    if ((ch === '/' && line[i + 1] === '/') || ch === '#') {
      while (i < line.length) {
        const commentCh = line[i]!;
        if (commentCh !== ' ' && commentCh !== '\t') out += commentCh;
        i += 1;
      }
      break;
    }
    if (ch === '"' || ch === "'" || ch === '`') {
      const triple = (ch === '"' || ch === "'") && line.startsWith(ch + ch + ch, i);
      if (triple) {
        const closer = ch + ch + ch;
        const end = line.indexOf(closer, i + 3);
        const stop = end === -1 ? line.length : end + 3;
        out += line.slice(i, stop);
        i = stop;
        continue;
      }
      out += ch;
      i += 1;
      while (i < line.length) {
        const quoted = line[i]!;
        out += quoted;
        i += 1;
        if (ch !== '`' && quoted === '\\' && i < line.length) {
          out += line[i]!;
          i += 1;
          continue;
        }
        if (quoted === ch) break;
      }
      continue;
    }
    out += ch;
    i += 1;
  }
  return out;
}

/** Comparison key: trim edges, and by default drop formatting spaces inside the line. */
function lineKey(line: string, ignoreSpaces: boolean): string {
  const trimmed = line.trim();
  return ignoreSpaces ? stripSpacesOutsideStrings(trimmed) : trimmed;
}

interface LineSpan {
  line: number;
  text: string;
  key: string;
}

interface SpanCursor {
  spans: LineSpan[];
  index: number;
  into: number;
  dirty: boolean;
  /** Characters from both sides that fell inside the open line. */
  aligned: string;
}

/** Non-blank lines. A blank line is a newline with nothing else on it. */
function contentSpans(lines: string[], ignoreSpaces: boolean): LineSpan[] {
  const spans: LineSpan[] = [];
  for (let index = 0; index < lines.length; index += 1) {
    const text = lines[index]!;
    const key = lineKey(text, ignoreSpaces);
    if (key === '') continue;
    spans.push({ line: index + 1, text, key });
  }
  return spans;
}

/**
 * Diff with line breaks removed. A line split across two rows still matches.
 * A line is a change when its own characters differ, or when the other side
 * has extra characters (such as spaces) inside that same span.
 */
function diffIgnoringNewlines(
  draftLines: string[],
  referenceLines: string[],
  ignoreSpaces: boolean,
): LineDiffResult {
  const draftSpans = contentSpans(draftLines, ignoreSpaces);
  const refSpans = contentSpans(referenceLines, ignoreSpaces);
  const draftChanged = new Set<number>();
  const draftKey = draftSpans.map((span) => span.key).join('');
  const refKey = refSpans.map((span) => span.key).join('');
  if (draftKey === refKey) {
    return {
      rows: draftSpans.map((span) => ({ mark: 'same', text: span.text, line: span.line })),
      addedLines: 0,
      removedLines: 0,
      draftChanged,
      identical: true,
    };
  }

  const draft: SpanCursor = { spans: draftSpans, index: 0, into: 0, dirty: false, aligned: '' };
  const reference: SpanCursor = { spans: refSpans, index: 0, into: 0, dirty: false, aligned: '' };
  const rows: LineDiffRow[] = [];
  let added = 0;
  let removed = 0;

  const finish = (cursor: SpanCursor, side: 'draft' | 'reference') => {
    const span = cursor.spans[cursor.index]!;
    const changed = cursor.dirty || cursor.aligned !== span.key;
    if (side === 'reference' && !changed) {
      cursor.index += 1;
      cursor.into = 0;
      cursor.dirty = false;
      cursor.aligned = '';
      return;
    }
    const mark: LineDiffMark = changed ? (side === 'reference' ? 'removed' : 'added') : 'same';
    rows.push({ mark, text: span.text, line: span.line });
    if (mark === 'added') {
      draftChanged.add(span.line);
      added += 1;
    } else if (mark === 'removed') {
      removed += 1;
    }
    cursor.index += 1;
    cursor.into = 0;
    cursor.dirty = false;
    cursor.aligned = '';
  };

  const pull = (
    cursor: SpanCursor,
    text: string,
    changed: boolean,
    side: 'draft' | 'reference',
  ) => {
    let left = text;
    while (left.length > 0 && cursor.index < cursor.spans.length) {
      const span = cursor.spans[cursor.index]!;
      const take = Math.min(span.key.length - cursor.into, left.length);
      cursor.aligned += left.slice(0, take);
      if (changed) cursor.dirty = true;
      cursor.into += take;
      left = left.slice(take);
      if (cursor.into < span.key.length) break;
      finish(cursor, side);
    }
  };

  // Removed characters belong to the reference; added characters belong to the draft.
  // A removed run that lands inside an open draft line is part of that line's span,
  // so a space that only one side has still marks both lines.
  for (const change of diffChars(refKey, draftKey)) {
    if (change.added) {
      if (reference.index < reference.spans.length && reference.into > 0) {
        reference.dirty = true;
        reference.aligned += change.value;
      }
      pull(draft, change.value, true, 'draft');
    } else if (change.removed) {
      if (draft.index < draft.spans.length && draft.into > 0) {
        draft.dirty = true;
        draft.aligned += change.value;
      }
      pull(reference, change.value, true, 'reference');
    } else {
      pull(draft, change.value, false, 'draft');
      pull(reference, change.value, false, 'reference');
    }
  }

  return {
    rows,
    addedLines: added,
    removedLines: removed,
    draftChanged,
    identical: added === 0 && removed === 0,
  };
}

/** A final newline, or a last line of only spaces, is not a change when spaces are ignored. */
function withoutTrailingBlanks(lines: string[]): string[] {
  let end = lines.length;
  while (end > 0 && lineKey(lines[end - 1] ?? '', true) === '') end -= 1;
  return lines.slice(0, end);
}

/**
 * Classic LCS diff over lines, capped so pathological inputs stay fast. Whitespace-only
 * edges are trimmed per line before comparing so re-indenting doesn't read as a rewrite.
 * Formatting spaces inside a line are ignored unless `ignoreSpaces` is set to false.
 * Spaces inside quotes still count. A trailing blank line is ignored with them.
 * Line breaks are ignored unless `ignoreNewlines` is set to false.
 */
export function diffLines(
  draft: string,
  reference: string,
  options: LineDiffOptions = {},
): LineDiffResult {
  const ignoreSpaces = options.ignoreSpaces !== false;
  const ignoreNewlines = options.ignoreNewlines !== false;
  const rawA = draft.split('\n');
  const rawB = reference.split('\n');
  const draftChanged = new Set<number>();

  if (rawA.length > MAX_DIFF_LINES || rawB.length > MAX_DIFF_LINES) {
    const rows: LineDiffRow[] = rawA.map((text, index) => ({
      mark: 'same',
      text,
      line: index + 1,
    }));
    const identical = ignoreNewlines
      ? contentSpans(rawA, ignoreSpaces)
          .map((span) => span.key)
          .join('') ===
        contentSpans(rawB, ignoreSpaces)
          .map((span) => span.key)
          .join('')
      : (() => {
          const a = ignoreSpaces ? withoutTrailingBlanks(rawA) : rawA;
          const b = ignoreSpaces ? withoutTrailingBlanks(rawB) : rawB;
          return (
            a.length === b.length &&
            a.every(
              (line, index) =>
                lineKey(line, ignoreSpaces) === lineKey(b[index] ?? '', ignoreSpaces),
            )
          );
        })();
    return { rows, addedLines: 0, removedLines: 0, draftChanged, identical };
  }

  if (ignoreNewlines) return diffIgnoringNewlines(rawA, rawB, ignoreSpaces);

  const a = ignoreSpaces ? withoutTrailingBlanks(rawA) : rawA;
  const b = ignoreSpaces ? withoutTrailingBlanks(rawB) : rawB;

  const ka = a.map((line) => lineKey(line, ignoreSpaces));
  const kb = b.map((line) => lineKey(line, ignoreSpaces));

  let start = 0;
  while (start < a.length && start < b.length && ka[start] === kb[start]) {
    start += 1;
  }

  let suffix = 0;
  while (
    suffix < a.length - start &&
    suffix < b.length - start &&
    ka[a.length - 1 - suffix] === kb[b.length - 1 - suffix]
  ) {
    suffix += 1;
  }

  const rows: LineDiffRow[] = [];
  let added = 0;
  let removed = 0;

  for (let p = 0; p < start; p += 1) {
    rows.push({ mark: 'same', text: a[p]!, line: p + 1 });
  }

  const midALen = a.length - start - suffix;
  const midBLen = b.length - start - suffix;

  if (midALen === 0 && midBLen === 0) {
    for (let s = a.length - suffix; s < a.length; s += 1) {
      rows.push({ mark: 'same', text: a[s]!, line: s + 1 });
    }
    return {
      rows,
      addedLines: 0,
      removedLines: 0,
      draftChanged,
      identical: true,
    };
  }

  if (midALen === 0) {
    for (let j = 0; j < midBLen; j += 1) {
      const refIdx = start + j;
      rows.push({ mark: 'removed', text: b[refIdx]!, line: refIdx + 1 });
      removed += 1;
    }
  } else if (midBLen === 0) {
    for (let i = 0; i < midALen; i += 1) {
      const draftIdx = start + i;
      rows.push({ mark: 'added', text: a[draftIdx]!, line: draftIdx + 1 });
      draftChanged.add(draftIdx + 1);
      added += 1;
    }
  } else {
    const width = midBLen + 1;
    const lengths = new Int32Array((midALen + 1) * width);
    for (let i = midALen - 1; i >= 0; i -= 1) {
      const row = i * width;
      const below = row + width;
      const kaVal = ka[start + i]!;
      for (let j = midBLen - 1; j >= 0; j -= 1) {
        lengths[row + j] =
          kaVal === kb[start + j]!
            ? lengths[below + j + 1]! + 1
            : Math.max(lengths[below + j]!, lengths[row + j + 1]!);
      }
    }

    let i = 0;
    let j = 0;
    while (i < midALen && j < midBLen) {
      const draftIdx = start + i;
      const refIdx = start + j;
      if (ka[draftIdx] === kb[refIdx]) {
        rows.push({ mark: 'same', text: a[draftIdx]!, line: draftIdx + 1 });
        i += 1;
        j += 1;
      } else if (lengths[(i + 1) * width + j]! >= lengths[i * width + j + 1]!) {
        rows.push({ mark: 'added', text: a[draftIdx]!, line: draftIdx + 1 });
        draftChanged.add(draftIdx + 1);
        added += 1;
        i += 1;
      } else {
        rows.push({ mark: 'removed', text: b[refIdx]!, line: refIdx + 1 });
        removed += 1;
        j += 1;
      }
    }
    for (; i < midALen; i += 1) {
      const draftIdx = start + i;
      rows.push({ mark: 'added', text: a[draftIdx]!, line: draftIdx + 1 });
      draftChanged.add(draftIdx + 1);
      added += 1;
    }
    for (; j < midBLen; j += 1) {
      const refIdx = start + j;
      rows.push({ mark: 'removed', text: b[refIdx]!, line: refIdx + 1 });
      removed += 1;
    }
  }

  for (let s = a.length - suffix; s < a.length; s += 1) {
    rows.push({ mark: 'same', text: a[s]!, line: s + 1 });
  }

  return {
    rows,
    addedLines: added,
    removedLines: removed,
    draftChanged,
    identical: added === 0 && removed === 0,
  };
}
