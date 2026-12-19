type IoTokenKind =
  | 'key'
  | 'str'
  | 'num'
  | 'lit'
  | 'ident'
  | 'op'
  | 'punct'
  | 'bracket'
  | 'ws'
  | 'text';

export type IoToken = Readonly<{
  text: string;
  kind: IoTokenKind;
  /** Nesting depth for brackets (the open and its close share a depth). */
  depth?: number;
}>;

const OPENERS = '([{';
const CLOSERS = ')]}';
const OPERATOR = /[+\-*/%=<>!&|^~?]/;
const IDENT_START = /[A-Za-z_$]/;
const IDENT_BODY = /[A-Za-z0-9_$]/;
const NUMBER = /-?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?/y;
const LITERALS = new Set([
  'true',
  'false',
  'null',
  'undefined',
  'True',
  'False',
  'None',
  'nil',
  'NaN',
  'Infinity',
]);

function isSpace(ch: string | undefined): boolean {
  return ch !== undefined && /\s/.test(ch);
}

function isDigit(ch: string | undefined): boolean {
  return ch !== undefined && ch >= '0' && ch <= '9';
}

function nextNonSpace(source: string, from: number): string | undefined {
  let j = from;
  while (j < source.length && isSpace(source[j])) j++;
  return source[j];
}

/** A leading `-` is a sign only where a value may start, never after an operand. */
function signPosition(prev: IoToken | undefined): boolean {
  if (!prev) return true;
  if (prev.kind === 'op' || prev.kind === 'punct') return true;
  return prev.kind === 'bracket' && OPENERS.includes(prev.text);
}

function readQuoted(source: string, start: number): number {
  const quote = source[start];
  let j = start + 1;
  while (j < source.length) {
    if (source[j] === '\\') {
      j += 2;
      continue;
    }
    if (source[j] === quote) return j + 1;
    j++;
  }
  return source.length;
}

/**
 * Lexes an example value — JSON, a bare array, or an arithmetic expression —
 * into display tokens. Lossless: the token texts concatenate back to `source`.
 */
export function tokenizeIoValue(source: string): IoToken[] {
  const tokens: IoToken[] = [];
  const stack: string[] = [];
  let prev: IoToken | undefined;
  let i = 0;

  const push = (token: IoToken) => {
    tokens.push(token);
    if (token.kind !== 'ws') prev = token;
  };
  const inObject = () => stack[stack.length - 1] === '{';

  while (i < source.length) {
    const ch = source[i]!;

    if (isSpace(ch)) {
      let j = i + 1;
      while (j < source.length && isSpace(source[j])) j++;
      push({ text: source.slice(i, j), kind: 'ws' });
      i = j;
      continue;
    }

    if (ch === '"' || ch === "'") {
      const end = readQuoted(source, i);
      const isKey = inObject() && nextNonSpace(source, end) === ':';
      push({ text: source.slice(i, end), kind: isKey ? 'key' : 'str' });
      i = end;
      continue;
    }

    const startsNumber =
      isDigit(ch) ||
      (ch === '.' && isDigit(source[i + 1])) ||
      (ch === '-' &&
        (isDigit(source[i + 1]) || (source[i + 1] === '.' && isDigit(source[i + 2]))) &&
        signPosition(prev));
    if (startsNumber) {
      NUMBER.lastIndex = i;
      const match = NUMBER.exec(source);
      const end = match ? i + match[0].length : i + 1;
      push({ text: source.slice(i, end), kind: 'num' });
      i = end;
      continue;
    }

    if (IDENT_START.test(ch)) {
      let j = i + 1;
      while (j < source.length && IDENT_BODY.test(source[j]!)) j++;
      const word = source.slice(i, j);
      const kind = LITERALS.has(word)
        ? 'lit'
        : inObject() && nextNonSpace(source, j) === ':'
          ? 'key'
          : 'ident';
      push({ text: word, kind });
      i = j;
      continue;
    }

    if (OPENERS.includes(ch)) {
      push({ text: ch, kind: 'bracket', depth: stack.length });
      stack.push(ch);
      i++;
      continue;
    }

    if (CLOSERS.includes(ch)) {
      if (stack.length > 0) stack.pop();
      push({ text: ch, kind: 'bracket', depth: stack.length });
      i++;
      continue;
    }

    if (ch === ',' || ch === ':' || ch === ';' || ch === '·') {
      push({ text: ch, kind: 'punct' });
      i++;
      continue;
    }

    if (OPERATOR.test(ch)) {
      let j = i + 1;
      while (j < source.length && OPERATOR.test(source[j]!) && source[j] !== '-') j++;
      push({ text: source.slice(i, j), kind: 'op' });
      i = j;
      continue;
    }

    push({ text: ch, kind: 'text' });
    i++;
  }

  return tokens;
}

/** Splits a token stream on newlines so each display line can carry a gutter number. */
export function splitIoLines(tokens: readonly IoToken[]): IoToken[][] {
  const lines: IoToken[][] = [[]];
  for (const token of tokens) {
    const parts = token.text.split('\n');
    parts.forEach((part, index) => {
      if (index > 0) lines.push([]);
      if (part) lines[lines.length - 1]!.push({ ...token, text: part });
    });
  }
  return lines;
}
