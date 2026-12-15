/**
 * Noise-free line model for a solution's source — the substrate every other
 * module in this folder reads.
 *
 * Comments and string *bodies* are blanked (the quotes survive, so `range 26`
 * and `for ch in "abc"` stay distinguishable from a variable bound), and each
 * line is stamped with its block nesting depth. Brace languages (Go, Java) get
 * depth from `{`/`}` balance; Python gets it from an indent stack. Pure and
 * framework-free so the same reader can serve tests, the review card and any
 * future build-time pass.
 */
import { normalizeProgrammingLanguage, type ProgrammingLanguage } from '@/lib/programmingLanguage';

type CodeFamily = 'brace' | 'indent';

export interface ScannedLine {
  /** 0-based index into the original source. */
  line: number;
  /** Comment- and string-body-free text, trimmed. Empty for a blank line. */
  text: string;
  /** Leading whitespace columns (tab counts as 4). */
  indent: number;
  /** Block nesting depth at the start of this line. */
  depth: number;
}

export interface ScannedSource {
  language: ProgrammingLanguage | null;
  family: CodeFamily;
  lines: ScannedLine[];
}

const TAB_WIDTH = 4;

function indentColumns(raw: string): number {
  let columns = 0;
  for (const ch of raw) {
    if (ch === ' ') columns += 1;
    else if (ch === '\t') columns += TAB_WIDTH;
    else break;
  }
  return columns;
}

/**
 * Blank comments and string bodies while preserving the line count, so every
 * reported line number still points at the learner's own source.
 */
function stripNoise(source: string, family: CodeFamily): string[] {
  const lines: string[] = [];
  let current = '';
  let index = 0;
  const length = source.length;

  const endLine = () => {
    lines.push(current);
    current = '';
  };

  while (index < length) {
    const ch = source[index]!;
    const next = source[index + 1];

    if (ch === '\n') {
      endLine();
      index += 1;
      continue;
    }
    // `//` and `/*` are comments only in the brace family: in Python `//` is
    // floor division, and blanking it hid every `n //= 10` halving loop.
    if (family === 'brace' && ch === '/' && next === '/') {
      while (index < length && source[index] !== '\n') index += 1;
      continue;
    }
    if (family === 'brace' && ch === '/' && next === '*') {
      index += 2;
      while (index < length && !(source[index] === '*' && source[index + 1] === '/')) {
        if (source[index] === '\n') endLine();
        index += 1;
      }
      index += 2;
      continue;
    }
    if (family === 'indent' && ch === '#') {
      while (index < length && source[index] !== '\n') index += 1;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === '`') {
      const triple = source.slice(index, index + 3);
      const isTriple = family === 'indent' && (triple === '"""' || triple === "'''");
      const terminator = isTriple ? triple : ch;
      // Only backticks and Python triple quotes may span lines; a stray quote on
      // a single line must not swallow the rest of the file.
      const multiline = isTriple || ch === '`';
      index += terminator.length;
      while (index < length) {
        if (!multiline && (source[index] === '\n' || source[index] === terminator)) break;
        if (multiline && source.startsWith(terminator, index)) break;
        if (
          source[index] === '\\' &&
          !isTriple &&
          index + 1 < length &&
          (multiline || source[index + 1] !== '\n')
        ) {
          index += 1;
        }
        if (source[index] === '\n') endLine();
        index += 1;
      }
      if (source[index] === '\n' && !multiline) {
        current += '""';
        continue;
      }
      index += terminator.length;
      current += '""';
      continue;
    }
    current += ch;
    index += 1;
  }
  endLine();
  return lines;
}

function braceDepths(texts: readonly string[]): number[] {
  const depths: number[] = [];
  let balance = 0;
  for (const text of texts) {
    let leadingClosers = 0;
    for (const ch of text.trimStart()) {
      if (ch === '}' || ch === ')' || ch === ']') leadingClosers += ch === '}' ? 1 : 0;
      else break;
    }
    depths.push(Math.max(0, balance - leadingClosers));
    for (const ch of text) {
      if (ch === '{') balance += 1;
      else if (ch === '}') balance -= 1;
    }
    balance = Math.max(0, balance);
  }
  return depths;
}

function indentDepths(texts: readonly string[]): number[] {
  const depths: number[] = [];
  const stack: number[] = [];
  for (const text of texts) {
    if (!text.trim()) {
      depths.push(stack.length);
      continue;
    }
    const columns = indentColumns(text);
    while (stack.length > 0 && columns <= stack[stack.length - 1]!) stack.pop();
    depths.push(stack.length);
    stack.push(columns);
  }
  return depths;
}

function codeFamilyFor(language: ProgrammingLanguage | null): CodeFamily {
  return language === 'python' ? 'indent' : 'brace';
}

export function scanSource(source: string, language?: string | undefined): ScannedSource {
  const normalized = normalizeProgrammingLanguage(language);
  const family = codeFamilyFor(normalized);
  const stripped = stripNoise(source, family);
  const depths = family === 'brace' ? braceDepths(stripped) : indentDepths(stripped);
  const lines = stripped.map((text, line) => ({
    line,
    text: text.trim(),
    indent: indentColumns(text),
    depth: depths[line] ?? 0,
  }));
  return { language: normalized, family, lines };
}
