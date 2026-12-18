/**
 * Lightweight, display-only syntax tokenizer for the Type-along surface.
 *
 * Returns a per-character token class for one line so the renderer can colour
 * each glyph while keeping full per-character control of the typing status
 * (done / caret / pending / masked). It is intentionally regex-free and
 * language-agnostic — a heuristic lexer covering the languages the studio ships
 * (Go / Python / JS-TS / Java / C-family), not a real parser. Multi-line strings
 * and block comments are only coloured on the line where they open.
 *
 * The token classes map onto the same VS Code Dark+/Light+ palette the
 * CodeMirror editor uses (see `lib/editor/editorTheme.ts`), so the two match.
 */

import { isGoRawBacktickLang, isHashCommentLang } from './typeAlongComments';
import { isDigit, isSkippable, isWordChar } from './typeAlongEngine';

export type SynType =
  | 'kw'
  | 'ctrl'
  | 'type'
  | 'fn'
  | 'var'
  | 'str'
  | 'comment'
  | 'num'
  | 'op'
  | 'plain';

/** Flow-control keywords — rendered in the "control" hue. */
const CONTROL = new Set([
  'if',
  'elif',
  'else',
  'for',
  'while',
  'do',
  'switch',
  'case',
  'default',
  'break',
  'continue',
  'return',
  'yield',
  'goto',
  'throw',
  'throws',
  'raise',
  'try',
  'catch',
  'except',
  'finally',
  'await',
  'async',
  'defer',
  'pass',
]);

/** Primitive / built-in type names — rendered in the "type" hue. */
const TYPES = new Set([
  'int',
  'int8',
  'int16',
  'int32',
  'int64',
  'uint',
  'uint8',
  'uint16',
  'uint32',
  'uint64',
  'long',
  'short',
  'byte',
  'rune',
  'float',
  'float32',
  'float64',
  'double',
  'bool',
  'boolean',
  'char',
  'string',
  'str',
  'void',
  'unsigned',
  'signed',
  'size_t',
  'number',
  'object',
  'any',
  'never',
  'unknown',
]);

/** Boolean / null literals — coloured like numbers, matching the editor theme. */
const LITERALS = new Set([
  'true',
  'false',
  'null',
  'nil',
  'none',
  'undefined',
  'True',
  'False',
  'None',
]);

/** Declaration / modifier / misc keywords — the general "keyword" hue. */
const KEYWORDS = new Set([
  'func',
  'function',
  'def',
  'fn',
  'lambda',
  'class',
  'struct',
  'interface',
  'enum',
  'trait',
  'impl',
  'record',
  'union',
  'const',
  'let',
  'var',
  'val',
  'mut',
  'static',
  'final',
  'auto',
  'new',
  'delete',
  'public',
  'private',
  'protected',
  'internal',
  'abstract',
  'virtual',
  'override',
  'import',
  'from',
  'export',
  'package',
  'namespace',
  'using',
  'module',
  'require',
  'this',
  'self',
  'super',
  'in',
  'is',
  'of',
  'as',
  'and',
  'or',
  'not',
  'with',
  'go',
  'chan',
  'map',
  'range',
  'type',
  'typeof',
  'instanceof',
  'sizeof',
  'typename',
  'template',
  'extends',
  'implements',
  'synchronized',
  'volatile',
  'constexpr',
]);

/**
 * End index (exclusive) of the numeric literal starting at `i`. Handles
 * 0x/0b/0o prefixes, an interior fraction dot (only when followed by a digit,
 * so `5.toString` keeps the `.` as an operator), and a signed exponent
 * (`1e-10`). A bare letter run after a decimal (e.g. `10xff`) is left to the
 * identifier scanner rather than swallowed.
 */
function scanNumber(text: string, i: number, n: number): number {
  const prefix = text[i] === '0' ? (text[i + 1] ?? '') : '';
  if (prefix === 'x' || prefix === 'X') {
    let k = i + 2;
    while (k < n && /[0-9a-fA-F_]/.test(text[k]!)) k++;
    return k;
  }
  if (prefix === 'b' || prefix === 'B') {
    let k = i + 2;
    while (k < n && /[01_]/.test(text[k]!)) k++;
    return k;
  }
  if (prefix === 'o' || prefix === 'O') {
    let k = i + 2;
    while (k < n && /[0-7_]/.test(text[k]!)) k++;
    return k;
  }
  let k = i;
  while (k < n && /[0-9_]/.test(text[k]!)) k++;
  if (text[k] === '.' && k + 1 < n && isDigit(text[k + 1]!)) {
    k += 1;
    while (k < n && /[0-9_]/.test(text[k]!)) k++;
  }
  if (text[k] === 'e' || text[k] === 'E') {
    let m = k + 1;
    if (text[m] === '+' || text[m] === '-') m += 1;
    if (m < n && isDigit(text[m]!)) {
      k = m + 1;
      while (k < n && /[0-9_]/.test(text[k]!)) k++;
    }
  }
  return k;
}

/** Classify by lookup; 'ident' is resolved to fn/type/var by the caller. */
function classifyWord(word: string): SynType | 'ident' {
  if (CONTROL.has(word)) return 'ctrl';
  if (LITERALS.has(word)) return 'num';
  if (TYPES.has(word)) return 'type';
  if (KEYWORDS.has(word)) return 'kw';
  return 'ident';
}

/**
 * Per-character token classes for one line. Length equals `text.length`.
 */
export function tokenizeLine(text: string, lang?: string): SynType[] {
  const n = text.length;
  const out: SynType[] = new Array(n).fill('plain');
  const hashComment = isHashCommentLang(lang);
  const goRawBacktick = isGoRawBacktickLang(lang);
  let i = 0;

  const fill = (from: number, to: number, type: SynType) => {
    for (let k = from; k < to && k < n; k++) out[k] = type;
  };

  while (i < n) {
    const c = text[i]!;

    // Line comment: // (C-family) or (language-gated) #. In hash-comment
    // languages `//` is an operator (Python floor division).
    if (c === '/' && text[i + 1] === '/' && !hashComment) {
      fill(i, n, 'comment');
      break;
    }
    if (c === '#' && hashComment) {
      fill(i, n, 'comment');
      break;
    }
    // Block comment (only the portion on this line)
    if (c === '/' && text[i + 1] === '*' && !hashComment) {
      let k = i + 2;
      while (k < n && !(text[k] === '*' && text[k + 1] === '/')) k++;
      if (k < n) k += 2; // include closing */
      fill(i, k, 'comment');
      i = k;
      continue;
    }
    // Python triple-quoted string / docstring on this line
    if (hashComment && (c === '"' || c === "'") && text[i + 1] === c && text[i + 2] === c) {
      const delim = c + c + c;
      let k = i + 3;
      while (k < n) {
        if (text[k] === '\\') {
          k = Math.min(n, k + 2);
          continue;
        }
        if (text.startsWith(delim, k)) {
          k += 3;
          break;
        }
        k++;
      }
      fill(i, k, 'str');
      i = k;
      continue;
    }
    // String / char / template literal
    if (c === '"' || c === "'" || c === '`') {
      const rawBacktick = c === '`' && goRawBacktick;
      let k = i + 1;
      while (k < n) {
        if (text[k] === '\\' && !rawBacktick) {
          k += 2;
          continue;
        }
        if (text[k] === c) {
          k++;
          break;
        }
        k++;
      }
      fill(i, k, 'str');
      i = k;
      continue;
    }
    // Number
    if (isDigit(c)) {
      const k = scanNumber(text, i, n);
      fill(i, k, 'num');
      i = k;
      continue;
    }
    // Word: keyword / control / type / literal / function / variable
    if (isWordChar(c)) {
      let k = i;
      while (k < n && isWordChar(text[k]!)) k++;
      const word = text.slice(i, k);
      const classified = classifyWord(word);
      let type: SynType;
      if (classified === 'ident') {
        // Function call if the next typeable glyph is "(" (skip whitespace / Unicode).
        let m = k;
        while (m < n && isSkippable(text[m]!)) m++;
        if (text[m] === '(') type = 'fn';
        else if (/^[A-Z]/.test(word)) type = 'type';
        else type = 'var';
      } else {
        type = classified;
      }
      fill(i, k, type);
      i = k;
      continue;
    }
    // Operators / punctuation
    if ('{}()[];,.'.includes(c)) {
      out[i] = 'op';
      i++;
      continue;
    }
    if ('+-*/%=<>!&|^~?:'.includes(c)) {
      out[i] = 'op';
      i++;
      continue;
    }
    i++;
  }

  return out;
}
