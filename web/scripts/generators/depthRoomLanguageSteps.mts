/**
 * Derives a depth room's Build steps in Java and Python from the reference
 * solutions — the library behind build-depth-room-language-steps.mts.
 *
 * Depth rooms author each Build step as a slice of Go. Nothing here writes
 * Java or Python: every emitted line is copied from that language's reference
 * solution, and a room is emitted only when all of its steps pass
 * `checkLanguageSteps` (lines in order in the reference, no step repeating
 * another, well-formed blocks). Everything that fails stays on the Go steps.
 *
 * The alignment runs in three stages, each anchored on something more
 * trustworthy than free text:
 *
 *   A. Go step → Go reference. The step's statements are matched to the Go
 *      reference's statements, in order, preferring runs of adjacent ones —
 *      verbatim (whitespace aside) beats merely similar, and two assignments
 *      to different names never match. A verbatim line out of order, a
 *      paraphrased line between two found ones, and a paraphrased block header
 *      whose body was found are then placed by position. Authors write steps
 *      from that solution, so this is the same language and mostly verbatim.
 *   B. Go reference → target reference. The ports are structure-preserving
 *      translations, so each function's statements line up in order once the
 *      functions are paired by name (a Go closure is often a Java method
 *      declared after its caller). A monotone alignment (1:1, 1:2, 2:1 … up to
 *      3) scores statement groups by canonical tokens — control flow,
 *      operators, literals and identifiers, with `len(x)` ≈ `x.length` and the
 *      like — and a second pass learns the port's renames (`left` → `low`).
 *   C. Target lines → step snippet. Each step takes the target statements its
 *      Go statements map to, short unowned gaps between them (a swap the port
 *      spells through a temp), the declaration a taken line reads, and the
 *      closing brace of any block it opens and walks past; it is re-indented
 *      by the blocks it shows.
 *
 * Confidence gates drop a step (and so the room) when stage A finds less than
 * half of the step in the Go reference, or when the step's target lines share
 * too few tokens or names with the Go statements they stand for — a room
 * passes the mechanical check by construction far more easily than it earns it.
 */
import { formatStepCode } from '@/surfaces/learning/learn/memory-room/study/formatStepCode';
import {
  checkLanguageSteps,
  type StepIssue,
  type StepLanguage,
} from '@/surfaces/learning/learn/memory-room/study/languageStepCheck';

type SourceLanguage = 'go' | StepLanguage;

type UnitKind = 'code' | 'closer' | 'meta';

/** One logical statement of a source file: a line, or a bracketed run of lines. */
type Unit = {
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

type Source = Readonly<{ language: SourceLanguage; lines: string[]; units: Unit[] }>;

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

function indentOf(line: string): number {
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

function parseSource(text: string, language: SourceLanguage): Source {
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

type Token = Readonly<{ text: string; weight: number; ident: boolean }>;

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

function canonicalTokens(text: string, language: SourceLanguage): Token[] {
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
function snippetTokens(text: string, language: SourceLanguage): Token[] {
  return text.split('\n').flatMap((line) => canonicalTokens(line.trim(), language));
}

type Bag = Map<string, { weight: number; ident: boolean }>;

function bagOf(tokens: readonly Token[]): Bag {
  const bag: Bag = new Map();
  for (const token of tokens) {
    const entry = bag.get(token.text);
    if (entry) entry.weight += token.weight;
    else bag.set(token.text, { weight: token.weight, ident: token.ident });
  }
  return bag;
}

function total(bag: Bag): number {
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
function similarity(left: Bag, right: Bag, renames: ReadonlyMap<string, string>): number {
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

// ---------------------------------------------------------------------------
// Stage B: Go reference ↔ target reference, monotone group alignment.
// ---------------------------------------------------------------------------

const GROUPS: readonly (readonly [number, number])[] = [
  [1, 1],
  [1, 2],
  [2, 1],
  [1, 3],
  [3, 1],
  [2, 2],
];
const MATCH_FLOOR = 0.3;

type Alignment = Map<number, { target: number[]; score: number }>;

type AlignedPair = [number[], number[], number];

/** Monotone group alignment of two unit sequences (indexes into their sources). */
function alignSequence(
  go: Source,
  target: Source,
  left: readonly number[],
  right: readonly number[],
  renames: ReadonlyMap<string, string>,
): AlignedPair[] {
  const leftTokens = left.map((index) => canonicalTokens(go.units[index]!.text, 'go'));
  const rightTokens = right.map((index) =>
    canonicalTokens(target.units[index]!.text, target.language),
  );
  const n = left.length;
  const m = right.length;
  const score: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
  const move: ([number, number] | null)[][] = Array.from({ length: n + 1 }, () =>
    new Array<[number, number] | null>(m + 1).fill(null),
  );
  const simCache = new Map<string, number>();
  const groupSim = (i: number, a: number, j: number, b: number) => {
    const key = `${i},${a},${j},${b}`;
    const cached = simCache.get(key);
    if (cached != null) return cached;
    const value = similarity(
      bagOf(leftTokens.slice(i - a, i).flat()),
      bagOf(rightTokens.slice(j - b, j).flat()),
      renames,
    );
    simCache.set(key, value);
    return value;
  };
  for (let i = 0; i <= n; i += 1) {
    for (let j = 0; j <= m; j += 1) {
      if (!i && !j) continue;
      let best = -Infinity;
      let how: [number, number] | null = null;
      if (i > 0 && score[i - 1]![j]! > best) {
        best = score[i - 1]![j]!;
        how = [1, 0];
      }
      if (j > 0 && score[i]![j - 1]! > best) {
        best = score[i]![j - 1]!;
        how = [0, 1];
      }
      for (const [a, b] of GROUPS) {
        if (a > i || b > j) continue;
        const sim = groupSim(i, a, j, b);
        if (sim < MATCH_FLOOR) continue;
        const gain = sim - MATCH_FLOOR - 0.04 * (a + b - 2);
        const candidate = score[i - a]![j - b]! + gain;
        if (candidate > best) {
          best = candidate;
          how = [a, b];
        }
      }
      score[i]![j] = best;
      move[i]![j] = how;
    }
  }
  const pairs: AlignedPair[] = [];
  let i = n;
  let j = m;
  while (i > 0 || j > 0) {
    const [a, b] = move[i]![j]!;
    if (a && b) pairs.push([left.slice(i - a, i), right.slice(j - b, j), groupSim(i, a, j, b)]);
    i -= a;
    j -= b;
  }
  return pairs;
}

/** The function a unit declares, normalised across languages; null for other units. */
function functionName(unit: Unit, language: SourceLanguage): string | null {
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

type Segment = { name: string | null; units: number[] };

/**
 * A source cut into functions — each function's own statements, nested
 * functions cut out into segments of their own — plus the loose statements.
 * Ports keep a function's statements in order but not the functions: a Go
 * closure is often a Java private method declared after its caller.
 */
function segmentsOf(source: Source): Segment[] {
  const owner = new Map<number, Segment>();
  const loose: Segment = { name: null, units: [] };
  const segments: Segment[] = [];
  for (const unit of source.units) {
    if (unit.kind !== 'code') continue;
    const name = functionName(unit, source.language);
    if (name) {
      const segment: Segment = { name, units: [unit.index] };
      segments.push(segment);
      owner.set(unit.index, segment);
      continue;
    }
    let home: Segment = loose;
    for (const at of ancestors(source, unit.index)) {
      const found = owner.get(at);
      if (found) {
        home = found;
        break;
      }
    }
    home.units.push(unit.index);
    owner.set(unit.index, home);
  }
  return [loose, ...segments];
}

function alignSources(
  go: Source,
  target: Source,
  renames: ReadonlyMap<string, string>,
): { alignment: Alignment; pairs: AlignedPair[] } {
  const goSegments = segmentsOf(go);
  const targetSegments = segmentsOf(target);
  const pairs: AlignedPair[] = [];
  const pairedTarget = new Set<Segment>();
  const restGo: number[] = [];
  for (const segment of goSegments) {
    const twin = segment.name
      ? targetSegments.find(
          (candidate) => !pairedTarget.has(candidate) && candidate.name === segment.name,
        )
      : undefined;
    if (!twin) {
      restGo.push(...segment.units);
      continue;
    }
    pairedTarget.add(twin);
    pairs.push(...alignSequence(go, target, segment.units, twin.units, renames));
  }
  const restTarget = targetSegments
    .filter((segment) => !pairedTarget.has(segment))
    .flatMap((segment) => segment.units)
    .sort((a, b) => a - b);
  pairs.push(
    ...alignSequence(
      go,
      target,
      restGo.sort((a, b) => a - b),
      restTarget,
      renames,
    ),
  );
  const alignment: Alignment = new Map();
  for (const [goUnits, targetUnits, sim] of pairs) {
    for (const unit of goUnits) alignment.set(unit, { target: targetUnits, score: sim });
  }
  return { alignment, pairs };
}

/** Renames the port made, learned from statements the first pass aligned well. */
function learnRenames(
  go: Source,
  target: Source,
  pairs: readonly AlignedPair[],
): Map<string, string> {
  const votes = new Map<string, Map<string, number>>();
  for (const [goUnits, targetUnits, sim] of pairs) {
    if (sim < 0.45) continue;
    const goIdents = goUnits.flatMap((index) =>
      canonicalTokens(go.units[index]!.text, 'go').filter((token) => token.ident),
    );
    const targetIdents = targetUnits.flatMap((index) =>
      canonicalTokens(target.units[index]!.text, target.language).filter((token) => token.ident),
    );
    const targetSet = new Set(targetIdents.map((token) => token.text));
    const goSet = new Set(goIdents.map((token) => token.text));
    const lonelyGo = [...goSet].filter((ident) => !targetSet.has(ident));
    const lonelyTarget = [...targetSet].filter((ident) => !goSet.has(ident));
    if (!lonelyGo.length || !lonelyTarget.length) continue;
    // Identifiers in the same relative position are the likeliest pair.
    const goOrder = goIdents.map((token) => token.text).filter((ident) => lonelyGo.includes(ident));
    const targetOrder = targetIdents
      .map((token) => token.text)
      .filter((ident) => lonelyTarget.includes(ident));
    goOrder.forEach((ident, position) => {
      const guess =
        targetOrder[
          Math.min(
            targetOrder.length - 1,
            Math.round((position * targetOrder.length) / goOrder.length),
          )
        ]!;
      const tally = votes.get(ident) ?? new Map<string, number>();
      tally.set(guess, (tally.get(guess) ?? 0) + sim);
      votes.set(ident, tally);
    });
  }
  const renames = new Map<string, string>();
  const claimed = new Map<string, number>();
  for (const [ident, tally] of votes) {
    const ranked = [...tally.entries()].sort((a, b) => b[1] - a[1]);
    const [best, weight] = ranked[0]!;
    const runnerUp = ranked[1]?.[1] ?? 0;
    if (weight < 0.9 || weight < 2 * runnerUp) continue;
    if ((claimed.get(best) ?? 0) >= weight) continue;
    claimed.set(best, weight);
    renames.set(ident, best);
  }
  return renames;
}

// ---------------------------------------------------------------------------
// Stage A: Go step statements → Go reference units.
// ---------------------------------------------------------------------------

type Atom = Readonly<{ text: string; key: string; unit: number }>;

const STEP_MATCH_FLOOR = 0.5;
/**
 * What a match must beat to be worth taking: one verbatim line outweighs two
 * near misses, so `q := …{root}` is not traded for the signature it resembles
 * just to let the next line match too.
 */
const STEP_GAIN_OFFSET = 0.35;
const STEP_CHAIN_BONUS = 0.1;

function squash(text: string): string {
  return text.replace(/\s+/g, '');
}

function isCloserText(text: string): boolean {
  return /^[}\])]+[;,)]*$/.test(text.trim());
}

function referenceAtoms(go: Source): Atom[] {
  return go.units
    .filter((unit) => unit.kind === 'code')
    .flatMap((unit) =>
      formatStepCode(unit.text)
        .split('\n')
        .map((line) => line.trim())
        .filter((line) => line && !isCloserText(line))
        .map((line) => ({ text: line, key: squash(line), unit: unit.index })),
    );
}

type StepMatch = Readonly<{
  units: Map<number, number>;
  /** Share of the step's statements found in the Go reference. */
  coverage: number;
}>;

const CONTROL_HEAD = /^(?:}\s*)?(if|else|for|switch|select)\b/;

/** The code unit next to this one under the same parent, `step` places on. */
function siblingOf(go: Source, unit: number, step: 1 | -1): number | null {
  const parent = go.units[unit]!.parent;
  const siblings =
    parent == null
      ? go.units
          .filter((other) => other.parent == null && other.kind === 'code')
          .map((other) => other.index)
      : go.units[parent]!.children;
  const at = siblings.indexOf(unit);
  return at < 0 ? null : (siblings[at + step] ?? null);
}

/** Two statements of one kind: the same control keyword, or both plain statements. */
function sameShape(left: string, right: string): boolean {
  const head = (text: string) =>
    CONTROL_HEAD.exec(text)?.[1] ?? (/^(?:return|break|continue)\b/.exec(text)?.[0] || 'stmt');
  return head(left) === head(right) && /\{$/.test(left) === /\{$/.test(right);
}

/** Names a Go statement assigns, or null when it assigns nothing. */
function assignedNames(text: string): Set<string> | null {
  const head = /^([\w\s,.[\]*()]+?)\s*(?::=|[-+*/%&|^]?=|<<=|>>=)(?!=)/.exec(text);
  return head ? new Set(head[1]!.match(/[A-Za-z_]\w*/g) ?? []) : null;
}

/**
 * Two assignments to different names are different statements however alike
 * their right-hand sides read: `first := strs[0]` is not `c := strs[0][i]`.
 */
function assignsSameNames(left: string, right: string): boolean {
  const a = assignedNames(left);
  const b = assignedNames(right);
  if (!a || !b) return true;
  return [...a].some((name) => b.has(name));
}

function matchStep(stepLines: readonly string[], go: Source, atoms: readonly Atom[]): StepMatch {
  const wanted = stepLines
    .map((line) => ({ text: line.trim(), depth: /^\t*/.exec(line)![0].length }))
    .filter((line) => line.text && !isCloserText(line.text));
  const n = wanted.length;
  const m = atoms.length;
  const sims = wanted.map(({ text }) => {
    const key = squash(text);
    const bag = bagOf(canonicalTokens(text, 'go'));
    return atoms.map((atom) =>
      // Verbatim beats merely equivalent: `best := sum` is the declaration,
      // not the later `best = sum` that canonicalises to the same tokens.
      atom.key === key
        ? 1
        : Math.min(0.9, similarity(bag, bagOf(canonicalTokens(atom.text, 'go')), new Map())) *
          (assignsSameNames(text, atom.text) ? 1 : 0.7),
    );
  });
  // Two-state alignment: `best` over prefixes, `ending` with line i on atom j.
  // Consecutive step lines on consecutive reference statements earn a bonus,
  // so a step's `l++; r--` lands on the adjacent pair, not on two stray
  // copies of those lines elsewhere in the solution.
  const grid = () => Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
  const best = grid();
  const ending = grid();
  const chained: boolean[][] = Array.from({ length: n + 1 }, () =>
    new Array<boolean>(m + 1).fill(false),
  );
  const via: ('match' | 'up' | 'left')[][] = Array.from({ length: n + 1 }, () =>
    new Array<'match' | 'up' | 'left'>(m + 1).fill('up'),
  );
  for (let i = 1; i <= n; i += 1) {
    for (let j = 1; j <= m; j += 1) {
      const sim = sims[i - 1]![j - 1]!;
      ending[i]![j] = -Infinity;
      if (sim >= STEP_MATCH_FLOOR) {
        const gain = sim - STEP_GAIN_OFFSET;
        const fresh = best[i - 1]![j - 1]! + gain;
        const chain =
          i > 1 && j > 1 && ending[i - 1]![j - 1]! > -Infinity
            ? ending[i - 1]![j - 1]! + gain + STEP_CHAIN_BONUS
            : -Infinity;
        chained[i]![j] = chain > fresh;
        ending[i]![j] = Math.max(fresh, chain);
      }
      const up = best[i - 1]![j]!;
      const left = best[i]![j - 1]!;
      const here = ending[i]![j]!;
      if (here > up && here > left) {
        best[i]![j] = here;
        via[i]![j] = 'match';
      } else if (up >= left) {
        best[i]![j] = up;
        via[i]![j] = 'up';
      } else {
        best[i]![j] = left;
        via[i]![j] = 'left';
      }
    }
  }
  const matchedUnit: (number | null)[] = new Array<number | null>(n).fill(null);
  const matchedSim: number[] = new Array<number>(n).fill(0);
  let i = n;
  let j = m;
  let inChain = false;
  while (i > 0 && j > 0) {
    if (inChain || via[i]![j] === 'match') {
      matchedUnit[i - 1] = atoms[j - 1]!.unit;
      matchedSim[i - 1] = sims[i - 1]![j - 1]!;
      inChain = chained[i]![j]!;
      i -= 1;
      j -= 1;
    } else if (via[i]![j] === 'up') i -= 1;
    else j -= 1;
  }
  const taken = new Set(matchedUnit.filter((unit): unit is number => unit != null));
  // A verbatim line the in-order pass skipped (the step quotes two functions in
  // the other order) is still that line.
  wanted.forEach((line, index) => {
    if (matchedUnit[index] != null) return;
    const exact = atoms.find((atom) => atom.key === squash(line.text) && !taken.has(atom.unit));
    if (!exact) return;
    taken.add(exact.unit);
    matchedUnit[index] = exact.unit;
    matchedSim[index] = 1;
  });
  // A paraphrased statement between found ones (`exp >>= 1` after `x *= x`,
  // where the reference halves `N /= 2`) is the reference's statement in that
  // same place, when it has the same shape and the place is free.
  for (let changed = true; changed;) {
    changed = false;
    wanted.forEach((line, index) => {
      if (matchedUnit[index] != null) return;
      const before = index > 0 ? matchedUnit[index - 1] : null;
      const after = index + 1 < n ? matchedUnit[index + 1] : null;
      const candidates = [
        before != null ? siblingOf(go, before, 1) : null,
        after != null ? siblingOf(go, after, -1) : null,
      ];
      for (const unit of candidates) {
        if (unit == null || taken.has(unit) || !sameShape(line.text, go.units[unit]!.text))
          continue;
        taken.add(unit);
        matchedUnit[index] = unit;
        matchedSim[index] = STEP_MATCH_FLOOR;
        changed = true;
        return;
      }
    });
  }
  // A paraphrased header (`if isOpen(ch) {`) is still the header of the block
  // its matched body lines live in: name it by that block's own header.
  wanted.forEach((line, index) => {
    if (matchedUnit[index] != null || !/\{$/.test(line.text)) return;
    const keyword = CONTROL_HEAD.exec(line.text)?.[1];
    if (!keyword) return;
    const parents = new Set<number>();
    for (let k = index + 1; k < n && wanted[k]!.depth > line.depth; k += 1) {
      const unit = matchedUnit[k];
      if (wanted[k]!.depth !== line.depth + 1 || unit == null) continue;
      const parent = go.units[unit]!.parent;
      if (parent != null) parents.add(parent);
    }
    if (parents.size !== 1) return;
    const parent = [...parents][0]!;
    if (taken.has(parent) || CONTROL_HEAD.exec(go.units[parent]!.text)?.[1] !== keyword) return;
    taken.add(parent);
    matchedUnit[index] = parent;
    matchedSim[index] = STEP_MATCH_FLOOR;
  });
  const units = new Map<number, number>();
  let weighed = 0;
  let found = 0;
  wanted.forEach((line, index) => {
    const weight = total(bagOf(canonicalTokens(line.text, 'go'))) || 1;
    weighed += weight;
    const unit = matchedUnit[index];
    if (unit == null) return;
    found += weight * matchedSim[index]!;
    units.set(unit, Math.max(units.get(unit) ?? 0, matchedSim[index]!));
  });
  return { units, coverage: weighed ? found / weighed : 0 };
}

// ---------------------------------------------------------------------------
// Stage C: build each step's snippet from target units.
// ---------------------------------------------------------------------------

const STEP_COVERAGE_FLOOR = 0.5;
const TARGET_SIMILARITY_FLOOR = 0.35;
const TARGET_NAMING_FLOOR = 0.3;

function ancestors(source: Source, unit: number): number[] {
  const out: number[] = [];
  for (let at = source.units[unit]!.parent; at != null; at = source.units[at]!.parent) out.push(at);
  return out;
}

/** The last unit inside a unit's block (its deepest last descendant). */
function lastDescendant(source: Source, unit: number): number {
  let at = unit;
  while (source.units[at]!.children.length) at = source.units[at]!.children.at(-1)!;
  return at;
}

type BuiltStep = { snippet: string | null; reason: string | null };

/** `} else {`, `else {`, `else:` — an arm header that says nothing on its own. */
function isBareElseArm(text: string): boolean {
  return /^(?:}\s*)?else\s*(?:\{|:)$/.test(text.trim());
}

/** The unit whose block this unit's leading `}` closes. */
function openerOf(target: Source, index: number): number | null {
  return target.units.find((candidate) => candidate.closer === index)?.index ?? null;
}

/** Identifiers a Java/Python statement declares or assigns at its start. */
function declaredNames(text: string): string[] {
  const head = /^(?:final\s+)?(?:[\w.]+(?:<.*>)?(?:\[\])*\s+)?([\w\s,]+?)\s*=(?!=)/.exec(text);
  return head ? head[1]!.split(',').map((name) => name.trim().split(/\s+/).at(-1)!) : [];
}

function buildSnippet(
  target: Source,
  selected: ReadonlySet<number>,
  /** Units some step owns; lines this step pulls in are added to it. */
  claimed: Set<number>,
): BuiltStep {
  const chosen = new Set(selected);
  const free = (index: number) =>
    !claimed.has(index) && !chosen.has(index) && target.units[index]!.kind === 'code';
  // A port that spells one Go statement as several (a swap through a temp)
  // leaves the middle lines unmatched: fill short gaps no other step owns.
  const sorted = [...chosen].sort((a, b) => a - b);
  for (let k = 1; k < sorted.length; k += 1) {
    const [from, to] = [sorted[k - 1]!, sorted[k]!];
    const gap = Array.from({ length: to - from - 1 }, (_, offset) => from + 1 + offset);
    const parents = new Set([target.units[from]!.parent, target.units[to]!.parent, from]);
    const inside = (index: number) =>
      parents.has(target.units[index]!.parent) &&
      functionName(target.units[index]!, target.language) == null;
    if (gap.length && gap.length <= 3 && gap.every((index) => free(index) && inside(index)))
      for (const index of gap) chosen.add(index);
  }
  // A line that reads a value the line just above it declares needs that
  // declaration (`long f = freq.getOrDefault(t, 0L) + 1;` before `freq.put(t, f);`).
  for (const index of [...chosen].sort((a, b) => a - b)) {
    let above = index - 1;
    while (
      above >= 0 &&
      free(above) &&
      target.units[above]!.parent === target.units[index]!.parent
    ) {
      const names = declaredNames(target.units[above]!.text);
      const reads = (name: string) => new RegExp(`\\b${name}\\b`).test(target.units[index]!.text);
      if (!names.length || !names.some(reads)) break;
      chosen.add(above);
      above -= 1;
    }
  }
  // An `else` arm whose `if` belongs to another step: show the arm's body
  // without the header that would dangle.
  for (const index of [...chosen]) {
    const unit = target.units[index]!;
    if (!isBareElseArm(unit.text)) continue;
    const head =
      target.language === 'python'
        ? target.units
            .slice(0, index)
            .reverse()
            .find((candidate) => candidate.indent === unit.indent && candidate.kind === 'code')
        : (() => {
            const opener = openerOf(target, index);
            return opener == null ? undefined : target.units[opener];
          })();
    if (!head || !chosen.has(head.index)) chosen.delete(index);
  }
  if (!chosen.size) return { snippet: null, reason: 'no target statements' };
  // Close every block the step opens and then walks past or finishes.
  for (let pass = 0; pass < 2; pass += 1) {
    const last = Math.max(...chosen);
    for (const index of [...chosen].sort((a, b) => a - b)) {
      const unit = target.units[index]!;
      if (unit.closer == null || chosen.has(unit.closer)) continue;
      const end = lastDescendant(target, index);
      if (!(last > unit.closer || (end !== index && chosen.has(end)))) continue;
      // `} else {` closes this block only by opening the next arm: take it
      // when the step shows something of that arm, else leave the block open.
      const arm = target.units[unit.closer]!;
      const compound = arm.kind === 'code';
      if (
        compound &&
        !(
          arm.index < last &&
          lastDescendant(target, arm.index) !== arm.index &&
          [...chosen].some(
            (other) => other > arm.index && other <= lastDescendant(target, arm.index),
          )
        )
      )
        continue;
      chosen.add(unit.closer);
    }
  }
  const ordered = [...chosen].sort((a, b) => a - b);
  for (const index of ordered) claimed.add(index);
  const unitText: string[] = [];
  for (const index of ordered) {
    const unit = target.units[index]!;
    let depth: number;
    if (unit.kind === 'closer' || /^}/.test(unit.text)) {
      const opener = openerOf(target, index);
      if (opener == null || !chosen.has(opener)) {
        if (unit.kind === 'closer') continue;
        return { snippet: null, reason: 'an else/catch arm without its opening block' };
      }
      depth = ancestors(target, opener).filter((at) => chosen.has(at)).length;
    } else {
      depth = ancestors(target, index).filter((at) => chosen.has(at)).length;
    }
    const pad = ' '.repeat(4 * depth);
    const first = target.lines[unit.lines[0]!]!;
    const base = indentOf(first);
    for (const line of unit.lines) {
      const raw = target.lines[line]!;
      const extra = Math.max(0, indentOf(raw) - base);
      unitText.push(pad + ' '.repeat(extra) + raw.trim());
    }
  }
  return { snippet: unitText.join('\n'), reason: null };
}

// ---------------------------------------------------------------------------
// The room pass.
// ---------------------------------------------------------------------------

export type RoomStepInput = Readonly<{
  factId: string;
  /** The Go snippet as the Build rung shows it (composed, one statement per line). */
  goSnippet: string;
}>;

type RoomTranslationInput = Readonly<{
  steps: readonly RoomStepInput[];
  goReference: string;
  targetReference: string;
  language: StepLanguage;
}>;

type RoomTranslation =
  | Readonly<{ ok: true; snippets: Readonly<Record<string, string>>; aligned: number }>
  | Readonly<{
      ok: false;
      /** Steps that individually produced a snippet before the room failed. */
      aligned: number;
      reason: string;
      issues?: readonly StepIssue[];
      /** The snippets that were built, for the report. */
      snippets?: Readonly<Record<string, string>>;
    }>;

export function translateRoomSteps(input: RoomTranslationInput): RoomTranslation {
  const { steps, language } = input;
  const go = parseSource(input.goReference, 'go');
  const target = parseSource(input.targetReference, language);
  const first = alignSources(go, target, new Map());
  const renames = learnRenames(go, target, first.pairs);
  const { alignment } = renames.size ? alignSources(go, target, renames) : first;
  const atoms = referenceAtoms(go);

  // Stage A, then resolve Go units two steps both claim: the stronger claim keeps it.
  const matches = steps.map((step) => matchStep(step.goSnippet.split('\n'), go, atoms));
  const owner = new Map<number, { step: number; sim: number }>();
  matches.forEach((match, step) => {
    for (const [unit, sim] of match.units) {
      const current = owner.get(unit);
      if (!current || sim > current.sim) owner.set(unit, { step, sim });
    }
  });

  // Each step's target units; a target unit two steps reach goes to the step
  // whose Go statements reach it most strongly.
  const claims = new Map<number, { step: number; weight: number }>();
  const stepTargets = steps.map(() => new Set<number>());
  for (const [goUnit, { step, sim }] of owner) {
    const mapped = alignment.get(goUnit);
    if (!mapped) continue;
    for (const unit of mapped.target) {
      const weight = sim * mapped.score;
      const current = claims.get(unit);
      if (current && current.weight >= weight) continue;
      if (current) stepTargets[current.step]!.delete(unit);
      claims.set(unit, { step, weight });
      stepTargets[step]!.add(unit);
    }
  }

  const claimedUnits = new Set(claims.keys());
  const owned = steps.map(() => new Set<number>());
  for (const [goUnit, { step }] of owner) owned[step]!.add(goUnit);
  const snippets: Record<string, string> = {};
  const ordered: string[] = [];
  let aligned = 0;
  let failure: string | null = null;
  steps.forEach((step, index) => {
    const match = matches[index]!;
    const built = buildSnippet(target, stepTargets[index]!, claimedUnits);
    if (match.coverage < STEP_COVERAGE_FLOOR) {
      failure ??= `step ${step.factId}: only ${Math.round(match.coverage * 100)}% found in the Go reference`;
      return;
    }
    if (!built.snippet) {
      failure ??= `step ${step.factId}: ${built.reason}`;
      return;
    }
    // Judged against the Go reference statements the step was found in, so a
    // step that paraphrases the reference is not held to the port's names.
    const goTokens = [...owned[index]!]
      .sort((a, b) => a - b)
      .flatMap((unit) => canonicalTokens(go.units[unit]!.text, 'go'));
    const targetTokens = snippetTokens(built.snippet, language);
    const meaning = similarity(bagOf(goTokens), bagOf(targetTokens), renames);
    // Operators alone make unrelated lines look alike (a port's bounds check
    // against a slice expression): the step's names must carry over too.
    const names = (tokens: readonly Token[]) => bagOf(tokens.filter((token) => token.ident));
    const naming = goTokens.some((token) => token.ident)
      ? similarity(names(goTokens), names(targetTokens), renames)
      : 1;
    if (meaning < TARGET_SIMILARITY_FLOOR || naming < TARGET_NAMING_FLOOR) {
      failure ??= `step ${step.factId}: target lines carry too little of the step (${meaning.toFixed(2)}, names ${naming.toFixed(2)})`;
      snippets[step.factId] = built.snippet;
      return;
    }
    aligned += 1;
    snippets[step.factId] = built.snippet;
    ordered.push(built.snippet);
  });
  if (failure) return { ok: false, aligned, reason: failure, snippets };
  const issues = checkLanguageSteps(ordered, input.targetReference, language);
  if (issues.length) {
    const { rule, detail } = issues[0]!;
    return { ok: false, aligned, reason: `check: ${rule} — ${detail}`, issues, snippets };
  }
  return { ok: true, snippets, aligned };
}

// ---------------------------------------------------------------------------
// The artifact.
// ---------------------------------------------------------------------------

/** Room id → content id → language → fact id → the step's lines. */
export type DepthRoomStepEntries = Record<
  string,
  Record<string, Partial<Record<StepLanguage, Readonly<Record<string, string>>>>>
>;

const BANNER =
  '// AUTO-GENERATED by scripts/generators/build-depth-room-language-steps.mts — do not edit by hand.\n' +
  '// Run `npm run build-depth-room-language-steps` after changing a depth room or a reference solution.\n';

const SHARD_TYPE =
  'Readonly<\n  Record<\n    string,\n    Readonly<Record<string, Readonly<Partial<Record<' +
  "'java' | 'python', Readonly<Record<string, string>>>>>>>\n  >\n>";

function sortedObject<T>(record: Readonly<Record<string, T>>): Record<string, T> {
  return Object.fromEntries(Object.entries(record).sort(([a], [b]) => a.localeCompare(b)));
}

/**
 * The committed files, as `[path relative to src/content/_generated, body]`:
 * the index of lazy shard loaders, then one shard per hash bucket.
 */
export function renderDepthRoomLanguageStepFiles(
  entries: Readonly<DepthRoomStepEntries>,
  options: Readonly<{ shardCount: number; shardOf: (roomId: string) => number; coverage: string }>,
): [string, string][] {
  const shards = Array.from({ length: options.shardCount }, () => ({}) as DepthRoomStepEntries);
  for (const roomId of Object.keys(entries).sort()) {
    const contents = entries[roomId]!;
    shards[options.shardOf(roomId)]![roomId] = Object.fromEntries(
      Object.entries(sortedObject(contents)).map(([contentId, languages]) => [
        contentId,
        Object.fromEntries(
          (['java', 'python'] as const).flatMap((language) =>
            languages[language] ? [[language, languages[language]]] : [],
          ),
        ),
      ]),
    );
  }
  const index =
    `${BANNER}\n` +
    `/**\n * Lazy shards of the depth rooms' Build steps in Java and Python, placed by\n` +
    ` * \`depthRoomStepShard(roomId)\`. Coverage — ${options.coverage}.\n */\n` +
    `export const DEPTH_ROOM_LANGUAGE_STEP_SHARDS = [\n` +
    shards
      .map((_, shard) => `  () => import('./depthRoomLanguageSteps/shard${shard}'),\n`)
      .join('') +
    `] as const;\n`;
  return [
    ['depthRoomLanguageSteps.ts', index],
    ...shards.map((shard, number): [string, string] => [
      `depthRoomLanguageSteps/shard${number}.ts`,
      `${BANNER}\n/** Room id → content id → language → fact id → the step, copied from that language's reference solution. */\n` +
        `export const DEPTH_ROOM_LANGUAGE_STEPS: ${SHARD_TYPE} = ${JSON.stringify(shard, null, 2)};\n`,
    ]),
  ];
}
