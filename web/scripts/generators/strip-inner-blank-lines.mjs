/**
 * Remove blank lines inside function/method bodies.
 * Keeps blanks between top-level decls and between methods/funcs.
 * Shared by normalize-go-snippet and content densify scripts.
 */

const METHOD_HEAD_RE =
  /^(?:export\s+|async\s+)*(?:func\s+|def\s+|class\s+|interface\s+|enum\s+|type\s+|@(?:\w+)(?:\([^)]*\))?\s*)|(?:(?:public|private|protected|static|final|default|synchronized|native|abstract|override)\s+)+\S/;

function isMethodOrTypeHead(trimmed) {
  if (!trimmed) return false;
  if (METHOD_HEAD_RE.test(trimmed)) return true;
  if (/^[A-Z]\w*\s*\(/.test(trimmed)) return true;
  if (
    /^[\w.<>,[\]?\s]+\s+\w+\s*\(/.test(trimmed) &&
    !/^(if|for|while|switch|catch|return|new)\b/.test(trimmed)
  ) {
    return true;
  }
  return false;
}

function closesBlock(trimmed) {
  return trimmed === '}' || trimmed.endsWith('}');
}

function countBraces(trimmed) {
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
  return { opens, closes, startsClose: masked.trimStart().startsWith('}') };
}

function indentWidth(line) {
  let n = 0;
  for (const ch of line) {
    if (ch === ' ') n += 1;
    else if (ch === '\t') n += 4;
    else break;
  }
  return n;
}

function stripBraceLangInnerBlanks(lines) {
  const out = [];
  let depth = 0;
  let pendingBlank = false;
  let prevNonblank = '';

  const flushBlank = (next) => {
    if (!pendingBlank) return;
    pendingBlank = false;
    if (depth === 0) {
      out.push('');
      return;
    }
    if (closesBlock(prevNonblank) && isMethodOrTypeHead(next)) {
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
    const { opens, closes, startsClose } = countBraces(trimmed);
    out.push(raw.replace(/[ \t]+$/g, ''));
    prevNonblank = trimmed;
    depth = Math.max(0, depth + opens - closes + (startsClose ? 1 : 0));
  }
  return out;
}

function stripPythonInnerBlanks(lines) {
  const out = [];
  let pendingBlank = false;
  let prevIndent = 0;

  const flushBlank = (nextIndent, nextTrim) => {
    if (!pendingBlank) return;
    pendingBlank = false;
    if (/^(def|class)\b/.test(nextTrim) && nextIndent <= prevIndent) {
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
 * @param {string} source
 * @param {string} [lang]
 * @returns {string}
 */
export function stripInnerBlankLines(source, lang) {
  if (typeof source !== 'string' || !source) return source;
  const style = (lang ?? '').trim().toLowerCase();
  const lines = source.replace(/\r\n?/g, '\n').split('\n');
  const isPython = style === 'py' || style === 'python' || style === 'python3';
  const densified = isPython ? stripPythonInnerBlanks(lines) : stripBraceLangInnerBlanks(lines);
  let end = densified.length;
  while (end > 0 && (densified[end - 1] ?? '') === '') end--;
  return densified.slice(0, end).join('\n');
}
