/**
 * Source parsing, indentation tree construction, and canonical token
 * normalization for depth-room Build step translation.
 */
import type { StepLanguage } from '@/surfaces/learning/learn/memory-room/study/languageStepCheck';

export type SourceLanguage = 'go' | StepLanguage;

type UnitKind = 'code' | 'closer' | 'meta';

/** One logical statement of a source file: a line, or a bracketed run of lines. */
export type Unit = {
  index: number;
  /** Physical line indexes, in order. */
  lines: number[];
  text: string;
  /** Indentation of the first line, in columns. */
  indent: number;
  kind: UnitKind;
  parent: number | null;
  children: number[];
  /** Unit index of the line that closes this unit's brace block. */
  closer: number | null;
};

export type Source = Readonly<{ language: SourceLanguage; lines: string[]; units: Unit[] }>;

const COMMENT: Readonly<Record<SourceLanguage, RegExp>> = {
  go: /^(?:\/\/|\/\*|\*)/,
  java: /^(?:\/\/|\/\*|\*|@\w+)/,
  python: /^#/,
};

const META: Readonly<Record<SourceLanguage, RegExp>> = {
  go: /^(?:package\b|import\b)/,
  java: /^(?:package\b|import\b)/,
  python: /^(?:import\b|from\s+\S+\s+import\b)/,
};

export function indentOf(line: string): number {
  let columns = 0;
  for (const ch of line) {
    if (ch === ' ') columns += 1;
    else if (ch === '\t') columns += 4;
    else break;
  }
  return columns;
}

/** The line with literal contents blanked and trailing comments cut. */
function codeOnly(line: string, language: SourceLanguage): string {
  let out = '';
  let quote: string | null = null;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i]!;
    if (quote) {
      if (ch === '\\' && quote !== '`') i += 1;
      else if (ch === quote) {
        quote = null;
        out += ch;
      }
      continue;
    }
    if (ch === '"' || ch === "'" || (ch === '`' && language === 'go')) {
      quote = ch;
      out += ch;
      continue;
    }
    if (language !== 'python' && ch === '/' && line[i + 1] === '/') break;
    if (language === 'python' && ch === '#') break;
    out += ch;
  }
  return out.trimEnd();
}

/**
 * Whether a `{` that ends a line opens a block (statements follow) rather than a
 * composite or array literal (data follows). gofmt puts a space before a block
 * brace and none before a literal's; Java blocks follow `)`, `->` or a keyword.
 */
function opensBlock(code: string, language: SourceLanguage): boolean {
  if (!/\{$/.test(code)) return false;
  if (language === 'go') return /\s\{$/.test(code);
  return /(?:\)|->|\belse|\btry|\bfinally|\bdo|\bstatic|\bclass\s+.+|\binterface\s+.+|\benum\s+.+|\brecord\s+.+|\bthrows\s+[\w.,\s]+)\s*\{$/.test(
    code,
  );
}

/**
 * How far a line moves the bracket depth that makes the next line a
 * continuation. A brace that opens a block is not a continuation; one that
 * opens a literal is.
 */
function bracketDelta(
  code: string,
  language: SourceLanguage,
  depth: number,
  continuing: boolean,
): number {
  let delta = 0;
  const blockBrace = !continuing && opensBlock(code, language);
  for (let i = 0; i < code.length; i += 1) {
    const ch = code[i]!;
    if (ch === '(' || ch === '[') delta += 1;
    else if (ch === ')' || ch === ']') delta -= 1;
    else if (ch === '{') {
      if (language === 'python' || !(blockBrace && i === code.length - 1)) delta += 1;
    } else if (ch === '}') {
      if (language === 'python' || depth + delta > 0) delta -= 1;
    }
  }
  return language === 'python' && /\\$/.test(code) ? Math.max(delta, 1) : Math.max(delta, -depth);
}

export function parseSource(text: string, language: SourceLanguage): Source {
  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  const units: Unit[] = [];
  let pending: Unit | null = null;
  let depth = 0;
  let docstring = false;

  for (const [index, line] of lines.entries()) {
    const trimmed = line.trim();
    if (pending) {
      pending.lines.push(index);
      pending.text += ` ${trimmed}`;
      depth += bracketDelta(codeOnly(line, language), language, depth, true);
      if (depth <= 0) {
        depth = 0;
        pending = null;
      }
      continue;
    }
    if (language === 'python' && /^(?:[rbuf]*)("""|''')/.test(trimmed)) {
      const quote = /("""|''')/.exec(trimmed)![1]!;
      const closesHere = trimmed.indexOf(quote, trimmed.indexOf(quote) + 3) >= 0;
      if (!closesHere) docstring = !docstring;
      continue;
    }
    if (docstring) {
      if (/("""|''')/.test(trimmed)) docstring = false;
      continue;
    }
    if (!trimmed || COMMENT[language].test(trimmed)) continue;
    const code = codeOnly(line, language).trim();
    if (!code) continue;
    const unit: Unit = {
      index: units.length,
      lines: [index],
      text: trimmed,
      indent: indentOf(line),
      kind: META[language].test(code)
        ? 'meta'
        : language !== 'python' && /^[}\])]+[;,)]*$/.test(code)
          ? 'closer'
          : 'code',
      parent: null,
      children: [],
      closer: null,
    };
    units.push(unit);
    const delta = bracketDelta(code, language, 0, false);
    if (delta > 0) {
      depth = delta;
      pending = unit;
    }
  }

  // Indentation tree: a unit's parent is the nearest earlier unit indented less.
  const open: Unit[] = [];
  for (const unit of units) {
    if (unit.kind === 'meta') continue;
    while (open.length && open.at(-1)!.indent >= unit.indent) open.pop();
    if (unit.kind !== 'closer') {
      const parent = open.at(-1);
      if (parent) {
        unit.parent = parent.index;
        parent.children.push(unit.index);
      }
      open.push(unit);
    }
  }
  if (language !== 'python') {
    for (const unit of units) {
      if (unit.kind !== 'code' || !opensBlock(codeOnly(unit.text, language), language)) continue;
      const closer = units.find(
        (candidate) =>
          candidate.index > unit.index &&
          candidate.indent === unit.indent &&
          /^}/.test(candidate.text),
      );
      if (closer) unit.closer = closer.index;
    }
  }
  return { language, lines, units };
}

export function ancestors(source: Source, unit: number): number[] {
  const out: number[] = [];
  for (let at = source.units[unit]!.parent; at != null; at = source.units[at]!.parent) out.push(at);
  return out;
}

/** The last unit inside a unit's block (its deepest last descendant). */
export function lastDescendant(source: Source, unit: number): number {
  let at = unit;
  while (source.units[at]!.children.length) at = source.units[at]!.children.at(-1)!;
  return at;
}

/** The function a unit declares, normalised across languages; null for other units. */
export function functionName(unit: Unit, language: SourceLanguage): string | null {
  const text = unit.text;
  let name: string | undefined;
  if (language === 'go') {
    name =
      /^func\s+(?:\([^)]*\)\s*)?(\w+)\s*[([]/.exec(text)?.[1] ??
      /^(\w+)\s*:?=\s*func\s*\(/.exec(text)?.[1];
  } else if (language === 'python') {
    name = /^(?:async\s+)?def\s+(\w+)\s*\(/.exec(text)?.[1];
  } else if (!/^(?:if|for|while|switch|return|new|else|catch|try|do|throw)\b/.test(text)) {
    const method =
      /^(?:(?:public|private|protected|static|final|abstract|synchronized)\s+)*(?:<[^>]+>\s+)?(?:[\w.]+(?:<.*>)?(?:\[\])*\s+)?(\w+)\s*\([^;]*\)\s*(?:throws\s+[\w.,\s]+)?\{/.exec(
        text,
      );
    name = method?.[1];
  }
  if (!name) return null;
  const key = name.toLowerCase().replace(/_/g, '');
  return key === 'constructor' || key === 'init' || (/^[A-Z]/.test(name) && language === 'java')
    ? 'constructor'
    : key;
}

// ---------------------------------------------------------------------------
// Canonical tokens: what two statements in different languages have in common.
// ---------------------------------------------------------------------------

const TYPE_WORDS = new Set(
  (
    'int long double float boolean bool char byte rune short string str void var final static ' +
    'private public protected integer character list arraylist linkedlist map hashmap treemap ' +
    'linkedhashmap set hashset treeset linkedhashset deque arraydeque queue priorityqueue stack ' +
    'object int64 int32 int16 int8 uint uint64 uint32 uint8 float64 float32 struct interface ' +
    'dict tuple optional iterable sequence any number const let'
  ).split(' '),
);

export type Token = Readonly<{ text: string; weight: number; ident: boolean }>;

const LEXEME =
  /"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|`[^`]*`|[A-Za-z_]\w*|\d+(?:\.\d+)?[LlFfDd]?|:=|==|!=|<=|>=|&&|\|\||\+\+|--|\+=|-=|\*=|\/=|%=|<<|>>|->|\/\/|\*\*|\S/g;

/** `Map<String, List<Long>>` → `Map`: type arguments are not comparisons. */
function withoutTypeArguments(code: string): string {
  let out = code;
  for (let before = ''; before !== out;) {
    before = out;
    out = out.replace(/\b([A-Z]\w*)\s*<[^<>()=;&|]*>/g, '$1');
  }
  return out;
}

export function canonicalTokens(text: string, language: SourceLanguage): Token[] {
  const code = codeOnly(text, language);
  const raw: string[] = [
    ...((language === 'java' ? withoutTypeArguments(code) : code).match(LEXEME) ?? []),
  ];
  const out: Token[] = [];
  const push = (value: string, weight: number, ident = false) =>
    out.push({ text: value, weight, ident });
  const head = raw[0];
  if (head === 'for' || head === 'while') {
    push('LOOP', 3);
    const kind =
      language === 'go'
        ? raw.includes('range')
          ? 'EACH'
          : raw.filter((token) => token === ';').length >= 2
            ? 'COUNT'
            : 'WHILE'
        : language === 'java'
          ? head === 'while'
            ? 'WHILE'
            : raw.includes(';')
              ? 'COUNT'
              : 'EACH'
          : head === 'while'
            ? 'WHILE'
            : raw.includes('range')
              ? 'COUNT'
              : 'EACH';
    push(kind, 1);
  }
  for (let i = 0; i < raw.length; i += 1) {
    const token = raw[i]!;
    const next = raw[i + 1];
    const prev = raw[i - 1];
    if (/^["'`]/.test(token)) {
      const body = token.slice(1, -1);
      push(body.length <= 1 ? `c:${body}` : `s:${body}`, 1.5);
      continue;
    }
    if (/^\d/.test(token)) {
      push(token.replace(/[LlFfDd]$/, ''), 1.5);
      continue;
    }
    if (/^[A-Za-z_]/.test(token)) {
      const word = token.toLowerCase().replace(/_/g, '');
      if (token === 'for' || token === 'while' || token === 'range' || token === 'in') continue;
      if (token === 'if') push('IF', 3);
      else if (token === 'elif') {
        push('ELSE', 3);
        push('IF', 3);
      } else if (token === 'else') push('ELSE', 3);
      else if (token === 'return') push('RETURN', 3);
      else if (token === 'break' || token === 'continue') push(token.toUpperCase(), 3);
      else if (token === 'panic' || token === 'throw' || token === 'raise') push('THROW', 3);
      else if (token === 'func' || token === 'def') push('FUNC', 3);
      else if (token === 'nil' || token === 'null' || token === 'None') push('NULL', 1.5);
      else if (token === 'true' || token === 'True') push('TRUE', 1.5);
      else if (token === 'false' || token === 'False') push('FALSE', 1.5);
      else if (token === 'and') push('&&', 1);
      else if (token === 'or') push('||', 1);
      else if (token === 'not') push('!', 1);
      else if (token === 'self' || token === 'this' || token === '_' || token === 'new') continue;
      else if (token === 'len' || ((token === 'length' || token === 'size') && prev === '.'))
        push('LEN', 1.5);
      else if (
        token === 'append' ||
        ((token === 'add' || token === 'push' || token === 'offer' || token === 'addLast') &&
          prev === '.')
      )
        push('ADD', 1.5);
      else if (token === 'max' || token === 'min' || token === 'abs')
        push(token.toUpperCase(), 1.5);
      else if (token === 'Math' && next === '.') continue;
      else if (
        prev === '.' &&
        (token === 'get' || token === 'charAt' || token === 'getOrDefault' || token === 'put')
      )
        push('[', 0.5);
      else if (prev === '.' && token === 'equals') push('==', 1);
      else if (
        TYPE_WORDS.has(word) ||
        (language === 'java' && /^[A-Z]/.test(token) && next !== '(')
      )
        continue;
      else if (token === 'make' || token === 'var' || token === 'const') continue;
      else push(word, 2, true);
      continue;
    }
    if (token === ':=') push('=', 1);
    else if (token === '+=' && language === 'python' && next === '1') {
      push('++', 1);
      i += 1;
    } else if (token === '-=' && language === 'python' && next === '1') {
      push('--', 1);
      i += 1;
    } else if (token === '//') push('/', 1);
    else if (
      /^(?:==|!=|<=|>=|&&|\|\||\+\+|--|\+=|-=|\*=|\/=|%=|<<|>>|\*\*|[-+*/%<>=!&|^[])$/.test(token)
    )
      push(token, token === '[' ? 0.5 : 1);
  }
  return out;
}

/** Tokens of a multi-line snippet, statement by statement. */
export function snippetTokens(text: string, language: SourceLanguage): Token[] {
  return text.split('\n').flatMap((line) => canonicalTokens(line.trim(), language));
}

type Bag = Map<string, { weight: number; ident: boolean }>;

export function bagOf(tokens: readonly Token[]): Bag {
  const bag: Bag = new Map();
  for (const token of tokens) {
    const entry = bag.get(token.text);
    if (entry) entry.weight += token.weight;
    else bag.set(token.text, { weight: token.weight, ident: token.ident });
  }
  return bag;
}

export function total(bag: Bag): number {
  let sum = 0;
  for (const entry of bag.values()) sum += entry.weight;
  return sum;
}

/** Identifiers that name the same thing across a port: `prev` ≈ `previous`. */
function sameIdent(a: string, b: string): boolean {
  if (a === b) return true;
  if (a.length < 3 || b.length < 3) return false;
  return a.startsWith(b) || b.startsWith(a);
}

/** Weighted Dice similarity of two token bags; identifiers match by rename. */
export function similarity(left: Bag, right: Bag, renames: ReadonlyMap<string, string>): number {
  const denominator = total(left) + total(right);
  if (!denominator) return 0;
  let shared = 0;
  const rightIdents = [...right.entries()].filter(([, entry]) => entry.ident);
  const usedRight = new Set<string>();
  for (const [text, entry] of left) {
    if (!entry.ident) {
      const other = right.get(text);
      if (other) shared += Math.min(entry.weight, other.weight);
      continue;
    }
    const renamed = renames.get(text) ?? text;
    const exact = right.get(renamed);
    if (exact?.ident && !usedRight.has(renamed)) {
      shared += Math.min(entry.weight, exact.weight);
      usedRight.add(renamed);
      continue;
    }
    const near = rightIdents.find(([other]) => !usedRight.has(other) && sameIdent(renamed, other));
    if (near) {
      shared += Math.min(entry.weight, near[1].weight) * 0.8;
      usedRight.add(near[0]);
    }
  }
  return (2 * shared) / denominator;
}
