/**
 * Remove blank lines inside function/method bodies so solution snippets stay dense.
 * Keeps blanks between top-level decls and between methods/funcs.
 */

const METHOD_HEAD_RE =
  /^(?:export\s+|async\s+)*(?:func\s+|def\s+|class\s+|interface\s+|enum\s+|type\s+|@(?:\w+)(?:\([^)]*\))?\s*)|(?:(?:public|private|protected|static|final|default|synchronized|native|abstract|override)\s+)+\S/;

function isMethodOrTypeHead(trimmed: string): boolean {
  if (!trimmed) return false;
  if (METHOD_HEAD_RE.test(trimmed)) return true;
  // Java constructor: `LRUCache(int capacity) {`
  if (/^[A-Z]\w*\s*\(/.test(trimmed)) return true;
  // Java/C-style method without access modifier: `List<Integer> foo(` / `int[] bar(`
  if (
    /^[\w.<>,\[\]?\s]+\s+\w+\s*\(/.test(trimmed) &&
    !/^(if|for|while|switch|catch|return|new)\b/.test(trimmed)
  ) {
    return true;
  }
  return false;
}

/** True when the previous non-blank line closed a block (possibly a one-line method). */
function closesBlock(trimmed: string): boolean {
  return trimmed === '}' || trimmed.endsWith('}');
}

/**
 * True when the previous non-blank line finished a declaration, so a blank after
 * it separates members rather than statements. `}` ends a block; `;` ends a
 * field or a one-line declaration — the blank between `private int queries;` and
 * the next method is class layout, not body padding.
 */
function endsDeclaration(trimmed: string): boolean {
  return closesBlock(trimmed) || trimmed.endsWith(';');
}

function countBraces(trimmed: string): { opens: number; closes: number } {
  if (!trimmed.includes('{') && !trimmed.includes('}')) {
    return { opens: 0, closes: 0 };
  }
  const masked = trimmed.replace(
    /`[^`\\]*(?:\\.[^`\\]*)*`|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\/\/.*$|\/\*[\s\S]*?\*\//g,
    (m) => ' '.repeat(m.length),
  );
  let opens = 0;
  let closes = 0;
  for (const ch of masked) {
    if (ch === '{') opens++;
    else if (ch === '}') closes++;
  }
  return { opens, closes };
}

function indentWidth(line: string): number {
  let n = 0;
  for (const ch of line) {
    if (ch === ' ') n += 1;
    else if (ch === '\t') n += 4;
    else break;
  }
  return n;
}

function stripBraceLangInnerBlanks(lines: string[]): string[] {
  const out: string[] = [];
  let depth = 0;
  let pendingBlank = false;
  let prevNonblank = '';

  const flushBlank = (next: string) => {
    if (!pendingBlank) return;
    pendingBlank = false;
    if (depth === 0) {
      out.push('');
      return;
    }
    if (endsDeclaration(prevNonblank) && isMethodOrTypeHead(next)) {
      out.push('');
    }
  };

  for (const raw of lines) {
    const trimmed = raw.trim();
    if (!trimmed) {
      pendingBlank = true;
      continue;
    }

    flushBlank(trimmed);

    const { opens, closes } = countBraces(trimmed);
    out.push(raw.replace(/[ \t]+$/g, ''));
    prevNonblank = trimmed;
    // A line's own closers count against it: `}` leaves the block it ends, and
    // `} else {` nets out flat. Adding a bonus for a leading `}` used to mean a
    // closing brace never decremented, so the first `}` in a file pinned depth
    // above zero forever and every later top-level blank read as body-internal.
    depth = Math.max(0, depth + opens - closes);
  }

  return out;
}

function stripPythonInnerBlanks(lines: string[]): string[] {
  const out: string[] = [];
  let pendingBlank = false;
  let prevIndent = 0;

  const flushBlank = (nextIndent: number, nextTrim: string) => {
    if (!pendingBlank) return;
    pendingBlank = false;

    if (/^(?:@|def\b|class\b)/.test(nextTrim) && nextIndent <= prevIndent) {
      out.push('');
      return;
    }
    if (prevIndent === 0 && nextIndent === 0) {
      out.push('');
    }
  };

  for (const raw of lines) {
    const trimmed = raw.trim();
    if (!trimmed) {
      pendingBlank = true;
      continue;
    }
    const ind = indentWidth(raw);
    flushBlank(ind, trimmed);
    out.push(raw.replace(/[ \t]+$/g, ''));
    prevIndent = ind;
  }

  return out;
}

/**
 * Strip blank lines that sit between statements inside function/method bodies.
 * Preserves blanks between top-level declarations and between methods.
 */
export function stripInnerBlankLines(source: string, lang?: string): string {
  if (typeof source !== 'string' || !source) return source;
  const style = (lang ?? '').trim().toLowerCase();
  const lines = source.replace(/\r\n?/g, '\n').split('\n');

  const isPython = style === 'py' || style === 'python' || style === 'python3';
  const densified = isPython ? stripPythonInnerBlanks(lines) : stripBraceLangInnerBlanks(lines);

  let end = densified.length;
  while (end > 0 && (densified[end - 1] ?? '') === '') end--;
  return densified.slice(0, end).join('\n');
}

/** How many blank lines `stripInnerBlankLines` removes (ignoring trailing EOF blanks). */
export function countInnerBlankLines(source: string, lang?: string): number {
  if (typeof source !== 'string' || !source) return 0;
  const normalized = source.replace(/\r\n?/g, '\n').replace(/\n+$/, '');
  if (!normalized) return 0;
  const before = normalized.split('\n').length;
  const afterText = stripInnerBlankLines(normalized, lang);
  const after = afterText === '' ? 0 : afterText.split('\n').length;
  return Math.max(0, before - after);
}
