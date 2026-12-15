import { escapeRegExp } from '@linearbits/shared/escapeRegExp';

/**
 * Position-preserving source masks. Comments and literal contents become
 * spaces (newlines survive), so structural scans — declarations, bracket
 * matching — can run on the mask and splice into the original at the same
 * offsets.
 */

export { escapeRegExp };

function blank(text: string): string {
  return text.replace(/[^\n]/g, ' ');
}

/** Tokens after which `/` starts a regex literal rather than a division. */
const REGEX_PREFIX = /(?:^|[(,=:[!&|?{};+\-*%<>~^]|\breturn|\btypeof|\bcase|\bin|\bof)\s*$/;

/** Java / JavaScript / TypeScript. Java has no regex literals, so it passes `regex: false`. */
export function maskCLike(code: string, regex = true): string {
  let out = '';
  let index = 0;
  const length = code.length;
  while (index < length) {
    const char = code[index]!;
    const next = code[index + 1];
    if (char === '/' && next === '/') {
      const end = code.indexOf('\n', index);
      const stop = end < 0 ? length : end;
      out += blank(code.slice(index, stop));
      index = stop;
      continue;
    }
    if (char === '/' && next === '*') {
      const end = code.indexOf('*/', index + 2);
      const stop = end < 0 ? length : end + 2;
      out += blank(code.slice(index, stop));
      index = stop;
      continue;
    }
    if (char === '"' && code.startsWith('"""', index)) {
      const end = code.indexOf('"""', index + 3);
      const stop = end < 0 ? length : end + 3;
      out += blank(code.slice(index, stop));
      index = stop;
      continue;
    }
    if (char === '"' || char === "'" || char === '`') {
      let cursor = index + 1;
      while (cursor < length && code[cursor] !== char) {
        if (code[cursor] === '\\') cursor += 1;
        else if (code[cursor] === '\n' && char !== '`') break;
        cursor += 1;
      }
      const stop = Math.min(length, cursor + 1);
      out += blank(code.slice(index, stop));
      index = stop;
      continue;
    }
    if (regex && char === '/' && REGEX_PREFIX.test(out.slice(Math.max(0, out.length - 12)))) {
      let cursor = index + 1;
      let inClass = false;
      while (cursor < length && code[cursor] !== '\n') {
        const current = code[cursor];
        if (current === '\\') cursor += 1;
        else if (current === '[') inClass = true;
        else if (current === ']') inClass = false;
        else if (current === '/' && !inClass) break;
        cursor += 1;
      }
      if (cursor < length && code[cursor] === '/') {
        const stop = cursor + 1;
        out += blank(code.slice(index, stop));
        index = stop;
        continue;
      }
    }
    out += char;
    index += 1;
  }
  return out;
}

const PY_STRING_START = /^(?:[rRbBuUfF]{0,2})("""|'''|"|')/;

/** Python: `#` comments and every string form (prefixed, triple-quoted). */
export function maskPython(code: string): string {
  let out = '';
  let index = 0;
  const length = code.length;
  while (index < length) {
    const char = code[index]!;
    if (char === '#') {
      const end = code.indexOf('\n', index);
      const stop = end < 0 ? length : end;
      out += blank(code.slice(index, stop));
      index = stop;
      continue;
    }
    const previous = index > 0 ? code[index - 1]! : '';
    const start = /[\w]/.test(previous) ? null : PY_STRING_START.exec(code.slice(index, index + 5));
    if (start) {
      const quote = start[1]!;
      let cursor = index + start[0].length;
      while (cursor < length) {
        if (code[cursor] === '\\') {
          cursor += 2;
          continue;
        }
        if (code.startsWith(quote, cursor)) break;
        if (quote.length === 1 && code[cursor] === '\n') break;
        cursor += 1;
      }
      const stop = Math.min(length, cursor + quote.length);
      out += blank(code.slice(index, stop));
      index = stop;
      continue;
    }
    out += char;
    index += 1;
  }
  return out;
}

const PAIRS: Readonly<Record<string, string>> = { '(': ')', '[': ']', '{': '}' };

/** Index of the bracket closing the one at `open` in a masked source, or -1. */
export function matchingClose(masked: string, open: number): number {
  const opener = masked[open];
  const closer = opener ? PAIRS[opener] : undefined;
  if (!opener || !closer) return -1;
  let depth = 0;
  for (let index = open; index < masked.length; index += 1) {
    const char = masked[index];
    if (char === opener) depth += 1;
    else if (char === closer) {
      depth -= 1;
      if (depth === 0) return index;
    }
  }
  return -1;
}

/** Brace depth at `position` in a masked source (0 = top level). */
export function braceDepth(masked: string, position: number): number {
  let depth = 0;
  for (let index = 0; index < position; index += 1) {
    if (masked[index] === '{') depth += 1;
    else if (masked[index] === '}') depth = Math.max(0, depth - 1);
  }
  return depth;
}
