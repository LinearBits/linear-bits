export interface LessonMathSpan {
  tex: string;
  display: boolean;
}

const OPEN = '';
const CLOSE = '';
const PLACEHOLDER = /(\d+)/g;

function isSpace(char: string | undefined): boolean {
  return char === undefined || /\s/.test(char);
}

/**
 * The closing `$` of inline math is the first unescaped `$` after the opener. If
 * that one cannot close (space before it, digit after it), the opener is a
 * literal dollar: "Pay $5 for $x$" keeps "$5 for " as text and lifts only `x`.
 */
function inlineClose(text: string, from: number): number {
  for (let at = from; at < text.length; at += 1) {
    if (text[at] === '\\') {
      at += 1;
    } else if (text[at] === '$') {
      return !isSpace(text[at - 1]) && !/\d/.test(text[at + 1] ?? '') ? at : -1;
    }
  }
  return -1;
}

/**
 * Lifts `$…$` and `$$…$$` math out of lesson text before inline markdown runs, so
 * `_` and `*` inside TeX never become emphasis. No space may sit just inside an
 * inline `$`, and no digit may follow the closing one, so "$5 and $10" stays text.
 * `\$` is a literal dollar and `\\` a literal backslash. Code spans (a backtick, at
 * least one non-backtick, a backtick — the inline tokenizer's rule) and link
 * targets `](…)` are copied untouched.
 */
export function protectLessonMath(text: string): { text: string; spans: LessonMathSpan[] } {
  const spans: LessonMathSpan[] = [];
  let out = '';
  let at = 0;
  const copy = (stop: number) => {
    out += text.slice(at, stop);
    at = stop;
  };
  const lift = (tex: string, display: boolean, stop: number) => {
    out += `${OPEN}${spans.length}${CLOSE}`;
    spans.push({ tex, display });
    at = stop;
  };
  while (at < text.length) {
    const char = text[at];
    const next = text[at + 1];
    if (char === '\\' && next === '$') {
      out += '$';
      at += 2;
    } else if (char === '\\' && next === '\\') {
      copy(at + 2);
    } else if (char === '`') {
      const end = next === '`' ? -1 : text.indexOf('`', at + 1);
      copy(end === -1 ? at + 1 : end + 1);
    } else if (char === ']' && next === '(') {
      const end = text.indexOf(')', at + 2);
      copy(end === -1 ? at + 2 : end + 1);
    } else if (char === '$' && next === '$') {
      const end = text.indexOf('$$', at + 2);
      const tex = end === -1 ? '' : text.slice(at + 2, end).trim();
      if (tex) lift(tex, true, end + 2);
      else copy(at + 2);
    } else if (char === '$' && !isSpace(next)) {
      const end = inlineClose(text, at + 1);
      if (end === -1) copy(at + 1);
      else lift(text.slice(at + 1, end), false, end + 1);
    } else {
      copy(at + 1);
    }
  }
  return { text: out, spans };
}

/** Splits protected text back into plain strings and the math spans it stands for. */
export function restoreLessonMath(
  text: string,
  spans: readonly LessonMathSpan[],
): Array<string | LessonMathSpan> {
  if (!spans.length) return [text];
  const parts: Array<string | LessonMathSpan> = [];
  let last = 0;
  for (const match of text.matchAll(PLACEHOLDER)) {
    const span = spans[Number(match[1])];
    if (!span) continue;
    if (match.index > last) parts.push(text.slice(last, match.index));
    parts.push(span);
    last = match.index + match[0].length;
  }
  if (last < text.length) parts.push(text.slice(last));
  return parts;
}

/** Puts the original `$…$` source back, for text that must stay literal (code). */
export function restoreLessonMathSource(text: string, spans: readonly LessonMathSpan[]): string {
  if (!spans.length) return text;
  return text.replace(PLACEHOLDER, (match, index: string) => {
    const span = spans[Number(index)];
    if (!span) return match;
    return span.display ? `$$${span.tex}$$` : `$${span.tex}$`;
  });
}
