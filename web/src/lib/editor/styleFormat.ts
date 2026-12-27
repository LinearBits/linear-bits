import { escapeRegExp } from '@/lib/utils/escapeRegExp';
import { normalizeEditorLanguage } from './languageAliases';
import { stripInnerBlankLines } from './stripInnerBlankLines';

// Compound operators, longest first, matched in ONE left-to-right pass: a
// per-operator loop let a shorter operator split a longer one the list did not
// guard (`||=` → `|| =`, `**=` → `* *=`, Go `&^=` → `& ^=`).
const COMPOUND_OPS = [
  ...'>>>= <<= >>= **= &&= ||= &^= === !== >>> == != <= >='.split(' '),
  ...'&& || += -= *= /= %= &= |= ^= << >> =>'.split(' '),
];
const COMPOUND_OP_RE = new RegExp(COMPOUND_OPS.map(escapeRegExp).join('|'), 'g');

const BLOCK_KEYWORD_BRACE_GO = /\b(if|for|switch|select|else|func|struct|interface)\s*\{/g;
const BLOCK_KEYWORD_BRACE_NONGO =
  /\b(if|for|while|switch|else|catch|finally|try|function|class)\s*\{/g;

// ─── Language helpers ──────────────────────────────────────────────────────

export type StyleLang = 'go' | 'js' | 'python' | 'java' | 'default';

export function styleLangFromId(lang?: string): StyleLang {
  const id = normalizeEditorLanguage(lang);
  if (id === 'go') return 'go';
  if (
    id === 'js' ||
    id === 'javascript' ||
    id === 'jsx' ||
    id === 'node' ||
    id === 'ts' ||
    id === 'typescript' ||
    id === 'tsx'
  )
    return 'js';
  if (id === 'py' || id === 'python' || id === 'python3') return 'python';
  if (id === 'java') return 'java';
  return 'default';
}

/** Indentation unit: tab for Go, 4 spaces for Java/Python, 2 spaces for JS/TS. */
function indentUnitForLang(lang?: string): string {
  const style = styleLangFromId(lang);
  if (style === 'go') return '\t';
  if (style === 'java' || style === 'python') return '    ';
  return '  ';
}

// ─── Literal / comment protection ──────────────────────────────────────────

/**
 * Matches (in priority order):
 *  raw strings `…`, double-quoted "…", single-quoted '…',
 *  line comments //…, block comments /* … *\/
 */
const LITERAL_SOURCE =
  /`[^`\\]*(?:\\.[^`\\]*)*`|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\/\/[^\n]*|\/\*[\s\S]*?\*\/|\/\*.*/
    .source;
const LITERAL_RE = new RegExp(LITERAL_SOURCE, 'g');
const PYTHON_LITERAL_RE = new RegExp(`${LITERAL_SOURCE}|#.*`, 'g');
/** A regex literal in expression position: spacing its insides changes what it matches. */
const JS_REGEX_SOURCE =
  /(?<=(?:^|[=(,:[!&|?{};+\-*%<>~^]|\breturn|\btypeof)\s*)\/(?![/*])(?:\\.|\[(?:\\.|[^\]\\\n])*\]|[^/\n\\[])+\/[a-z]*/
    .source;
const JS_LITERAL_RE = new RegExp(`${LITERAL_SOURCE}|${JS_REGEX_SOURCE}`, 'g');

function literalReFor(style: StyleLang | undefined): RegExp {
  if (style === 'python') return PYTHON_LITERAL_RE;
  return style === 'js' ? JS_LITERAL_RE : LITERAL_RE;
}

/**
 * Strings that can span lines, after everything that could hide their opener.
 * The formatter works a line at a time, so without this it would re-space and
 * re-indent the text of a docstring, a template, a raw string or a text block.
 */
const MULTILINE_STRING_RE: Partial<Record<StyleLang, RegExp>> = {
  python:
    /#[^\n]*|"""(?:\\[\s\S]|[^\\])*?"""|'''(?:\\[\s\S]|[^\\])*?'''|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'/g,
  java: /\/\/[^\n]*|\/\*[\s\S]*?\*\/|"""(?:\\[\s\S]|[^\\])*?"""|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'/g,
  go: /\/\/[^\n]*|\/\*[\s\S]*?\*\/|`[^`]*`|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'/g,
  js: /\/\/[^\n]*|\/\*[\s\S]*?\*\/|`(?:\\[\s\S]|[^`\\])*`|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'/g,
};

/**
 * Run `format` with every multi-line string swapped for a one-line string
 * literal, then put the originals back untouched.
 */
export function keepingMultilineStrings(
  source: string,
  lang: string | undefined,
  format: (masked: string) => string,
): string {
  const re = MULTILINE_STRING_RE[styleLangFromId(lang)];
  if (!re) return format(source);
  const kept: string[] = [];
  const masked = source.replace(/\r\n?/g, '\n').replace(re, (token) => {
    if (!token.includes('\n') || !/^(?:`|"""|''')/.test(token)) return token;
    kept.push(token);
    return `"\uE000${kept.length - 1}\uE000"`;
  });
  const formatted = format(masked);
  if (kept.length === 0) return formatted;
  return formatted.replace(/"\uE000(\d+)\uE000"/g, (_, i) => kept[Number(i)] ?? '');
}

/**
 * Exponent float literals (`1e-9`, `2.5E+3f`): the sign is part of the number,
 * so the binary-operator rules must not split it into `1e - 9`.
 */
// eslint-disable-next-line no-control-regex -- skips digits inside NUL placeholders
const EXP_NUMBER_RE = /(?<![\w.\x00])(?:\d+\.?\d*|\.\d+)[eE][+-]?\d+[a-zA-Z]*/g;

function protectLiterals(line: string, style?: StyleLang): { bare: string; slots: string[] } {
  const slots: string[] = [];
  const bare = line
    .replace(literalReFor(style), (m) => {
      const key = `\x00${slots.length}\x00`;
      slots.push(m);
      return key;
    })
    // Digit-bounded so the spacing rules still read it as a number operand.
    .replace(EXP_NUMBER_RE, (m) => {
      const key = `0\x01${slots.length}\x010`;
      slots.push(m);
      return key;
    });
  return { bare, slots };
}

function restoreLiterals(bare: string, slots: string[]): string {
  if (slots.length === 0) return bare;
  return (
    bare
      // eslint-disable-next-line no-control-regex -- placeholder tokens use NUL delimiters
      .replace(/\x00(\d+)\x00/g, (_, i) => slots[Number(i)] ?? '')
      // eslint-disable-next-line no-control-regex -- number placeholders use SOH delimiters
      .replace(/0\x01(\d+)\x010/g, (_, i) => slots[Number(i)] ?? '')
  );
}

function sourceLines(source: string): string[] {
  const normalized = source.includes('\r') ? source.replace(/\r\n?/g, '\n') : source;
  return normalized.replace(/\n+$/, '').split('\n');
}

function safeIndentUnit(unit: string): string {
  return unit === '\t' ? '\t' : unit || '  ';
}

// ─── Spacing rules ──────────────────────────────────────────────────────────

/** Keywords after which `+`/`-` can only be a sign, never a binary operator. */
const UNARY_SIGN_KEYWORDS: ReadonlySet<string> = new Set([
  'and',
  'assert',
  'await',
  'case',
  'elif',
  'else',
  'if',
  'in',
  'is',
  'not',
  'or',
  'return',
  'throw',
  'while',
  'yield',
]);

/** `(int) -1`: the sign belongs to the value being cast. */
const PRIMITIVE_CAST_RE = /\((?:byte|short|int|long|float|double|char)\)$/;

/** Unclosed `<` before a `>>`: generic brackets it closes, not a shift. */
function openGenericDepth(prefix: string): number {
  const opens = prefix.match(/<(?![<=])/g)?.length ?? 0;
  const closes = prefix.match(/(?<![=\->])>(?![>=])/g)?.length ?? 0;
  return opens - closes;
}

/**
 * Go `*` right after a type bracket (`[]*Node`, `[5]*T`, `map[int]*Node`) or
 * a func header's closing paren (`) *TreeNode {`) marks a pointer type.
 */
function isGoPointerStar(line: string, starAt: number): boolean {
  const before = line.slice(0, starAt);
  if (/\[\]$|(?:^|[^\w\])])\[\w*\]$|\bmap\[[^\]]*\]$/.test(before)) return true;
  return (
    before.endsWith(')') &&
    /^\s*func\b/.test(line) &&
    /^\s*\*\s*[A-Za-z_][\w.]*\s*\{?$/.test(line.slice(starAt))
  );
}

/**
 * Apply spacing rules to one line with literals already replaced by placeholders.
 *
 * Design principles:
 *  - Be CONSERVATIVE: only space operators when we are confident of context.
 *  - Never corrupt composite literals `Type{…}` or slice syntax `[i:j]`.
 *  - Go short-assign `:=` always gets spaces; bare `:` is left alone (too ambiguous).
 *  - `{` gets a space only when it follows `)` or a block-opening keyword.
 *  - `}` is NOT touched here; its placement is managed by `braceFormat`.
 */
function formatBareSpacing(bare: string, style: StyleLang): string {
  let s = bare;

  // 1. Commas: strip surrounding space, add exactly one after
  s = s.replace(/\s*,\s*/g, ', ');

  // 2. Go short-assign
  s = s.replace(/\s*:=\s*/g, ' := ');

  // 3. Compound operators (longest first). In Java/TS a `>>` closing nested
  //    generics (`List<List<Integer>>`) is two brackets, not a shift.
  s = s.replace(COMPOUND_OP_RE, (op: string, offset: number, whole: string) =>
    (op === '>>' || op === '>>>') &&
    (style === 'java' || style === 'js') &&
    openGenericDepth(whole.slice(0, offset)) >= op.length
      ? op
      : ` ${op} `,
  );

  // 4. Assignment `=` (standalone, not part of any compound op)
  s = s.replace(
    // eslint-disable-next-line no-control-regex -- placeholder tokens use NUL delimiters
    /([a-zA-Z0-9_\])])\s*(?<![!<>:+\-*/%&|^=])=(?![=>])\s*([a-zA-Z0-9_(["'`\x00\-])/g,
    '$1 = $2',
  );

  // 5. Arithmetic / bitwise binary operators (exclude `*` — handled separately).
  //    A sign after a keyword is unary: `return -1` must not become `return - 1`.
  s = s.replace(
    /([a-zA-Z0-9_\])])\s*([+\-/%&|^])\s*([a-zA-Z0-9_(\[])/g,
    (match, left: string, op: string, right: string, offset: number, whole: string) => {
      if (op === '-' || op === '+') {
        const word = /([A-Za-z_]\w*)$/.exec(whole.slice(0, offset + 1))?.[1];
        if (word && UNARY_SIGN_KEYWORDS.has(word)) return match;
        if (style === 'java' && PRIMITIVE_CAST_RE.test(whole.slice(0, offset + 1))) {
          return `${left} ${op}${right}`;
        }
      }
      return `${left} ${op} ${right}`;
    },
  );

  // 5b. Multiplication `*` only in clear arithmetic contexts (not pointer types).
  s = s.replace(
    /([)\]0-9])\s*\*\s*([(\[0-9a-zA-Z_])/g,
    (match: string, left: string, right: string, offset: number, whole: string) =>
      style === 'go' && isGoPointerStar(whole, offset + 1) ? match : `${left} * ${right}`,
  );

  // 5c. `} else {` / `} catch {` chains
  s = s.replace(/\}\s*(else|catch|finally)\s*\{/g, '} $1 {');

  // Semicolon before identifier: `;ok` → `; ok` (if-init, for clauses)
  s = s.replace(/;([a-zA-Z_])/g, '; $1');

  // Return type / slice after `)`: `)[]int` → `) []int`
  s = s.replace(/\)(?=\[)/g, ') ');

  // 6. `<` and `>` as comparison operators between word-like tokens.
  //    Skipped for Java and JS/TS, where `<T>` generics are common
  //    (`new Map<string, number>()` must not become `Map < string, number > ()`).
  if (style !== 'java' && style !== 'js') {
    s = s.replace(/([a-zA-Z0-9_\])]) *< *([a-zA-Z0-9_(])/g, '$1 < $2');
    s = s.replace(/([a-zA-Z0-9_\])]) *> *([a-zA-Z0-9_(])/g, '$1 > $2');
  }

  // 7. Space before `{` for block openers
  s = s.replace(/\)\s*\{/g, ') {');

  s = s.replace(style === 'go' ? BLOCK_KEYWORD_BRACE_GO : BLOCK_KEYWORD_BRACE_NONGO, '$1 {');

  // Func / function body brace: `func foo()[]int{` → `func foo()[]int {`
  if (/\bfunc(tion)?\b/.test(s)) {
    s = s.replace(/(\S)\s*\{\s*$/, '$1 {');
  }

  // For / while loop body brace: `for ... nums{` → `for ... nums {`
  if (/^\s*(for|while)\b/.test(s)) {
    s = s.replace(/(\S)\s*\{\s*$/, '$1 {');
  }

  // If-init body brace: `if x; ok{` → `if x; ok {`
  if (/^\s*if\b/.test(s)) {
    s = s.replace(/(\S)\s*\{\s*$/, '$1 {');
  }

  // 8. Keyword spacing before `(`:  `if(` → `if (`
  if (style === 'go') {
    s = s.replace(/\b(if|for|switch|select)\s*\(/g, '$1 (');
  } else {
    s = s.replace(/\b(if|for|while|switch|catch)\s*\(/g, '$1 (');
  }

  // 9. Remove spaces INSIDE parentheses: `f( x )` → `f(x)`
  s = s.replace(/\(\s+/g, '(').replace(/\s+\)/g, ')');

  // 10. Collapse any double-spaces introduced by the rules above
  s = s.replace(/ {2,}/g, ' ');

  return s.trimEnd();
}

/** Space every line, leaving the text of a block comment that spans lines alone. */
function spaceLines(source: string, style: StyleLang): string {
  let inComment = false;
  return sourceLines(source)
    .map((line) => {
      if (inComment) {
        inComment = !line.includes('*/');
        return line.trimEnd();
      }
      if (style !== 'python' && line.includes('/*')) {
        const last = protectLiterals(line.trim(), style).slots.at(-1) ?? '';
        inComment = last.startsWith('/*') && !last.endsWith('*/');
      }
      return formatLineSpacing(line, style);
    })
    .join('\n');
}

/** Normalize spacing on one source line (preserves leading indentation). */
export function formatLineSpacing(line: string, style: StyleLang): string {
  const trimmed = line.trim();
  if (!trimmed) return '';
  // Leave comment-only lines intact (only trim trailing space)
  if (
    trimmed.startsWith('//') ||
    trimmed.startsWith('#') ||
    trimmed.startsWith('/*') ||
    trimmed.startsWith('*')
  ) {
    return line.trimEnd();
  }
  const indent = line.slice(0, line.length - line.trimStart().length);
  const { bare, slots } = protectLiterals(trimmed, style);
  return indent + restoreLiterals(formatBareSpacing(bare, style), slots);
}

// ─── Inline-brace expansion ─────────────────────────────────────────────────

/**
 * Decide whether `{ … }` written inline on one line should be split onto
 * multiple lines.
 *
 * Expand (block context):
 *   `func foo() { return 1 }`  →  head ends with `)`
 *   `if (x > 0) { return x }`  →  head ends with `)`
 *   `} else { stmt }`           →  head ends with `}` (catch / else chain)
 *   `for { break }`             →  lastWord is `for` / block keyword
 *
 * Keep inline (composite literal / expression):
 *   `return []int{j, i}`        →  head ends with `t` from `int` – NOT a keyword
 *   `seen := map[int]int{v: i}` →  same
 *   `Point{x: 1, y: 2}`        →  identifier before `{`
 */
function shouldExpandBlock(headBeforeBrace: string): boolean {
  const h = headBeforeBrace.trimEnd();
  if (!h) return false;

  // After ), always a block opener
  if (h.endsWith(')')) return true;

  // After another closing brace (} else {, } catch {)
  if (h.endsWith('}')) return true;

  // Last identifier is a block keyword
  const lastWord = /\b(\w+)\s*$/.exec(h)?.[1];
  const BLOCK_KW_LAST = new Set([
    'else',
    'try',
    'finally',
    'do',
    'struct',
    'interface',
    'enum',
    'class',
    'namespace',
  ]);
  if (lastWord && BLOCK_KW_LAST.has(lastWord)) return true;

  // First word on the line is a block-opening keyword
  // (handles `func foo() ReturnType {`, `for {`, `switch x {`)
  const firstWord = /^\s*(\w+)/.exec(h)?.[1];
  const BLOCK_KW_FIRST = new Set([
    'func',
    'function',
    'if',
    'for',
    'while',
    'switch',
    'select',
    'case',
    'default',
    'try',
    'catch',
    'finally',
    'class',
    'struct',
    'interface',
  ]);
  if (firstWord && BLOCK_KW_FIRST.has(firstWord)) {
    // Do not mistake a slice/array/map composite literal in a header (e.g.
    // `for _, x := range []int{1, 2}`) for the block opener.
    if (/\[\s*\]\w*$|\[[^\]]+\]\w*$/.test(h)) return false;
    return true;
  }

  return false;
}

/** Split `} else {` / `} catch {` onto separate lines before brace expansion. */
function splitElseChains(source: string): string {
  return source.replace(/\}\s*(else|catch|finally)\s*\{/g, '} $1 {');
}

/** Words that continue the construct a closing brace ends, never a new statement. */
const BRACE_BOUND_WORDS: ReadonlySet<string> = new Set([
  'and',
  'as',
  'catch',
  'else',
  'extends',
  'finally',
  'from',
  'implements',
  'in',
  'instanceof',
  'is',
  'of',
  'or',
  'satisfies',
  'throws',
  'while',
]);

/**
 * A statement written after a closing brace starts its own line:
 * `} return -1;` → `}` + `return -1;`. Chains and closers that belong to the
 * brace stay with it: `} else`, `} catch`, `} finally`, `} while (…);`, `});`,
 * `},`, `};`, `}]`, `}}`, `}.then(…)`.
 */
function splitAfterClosingBrace(source: string, style: StyleLang): string {
  const out: string[] = [];
  for (const raw of sourceLines(source)) {
    const indent = raw.slice(0, raw.length - raw.trimStart().length);
    const { bare, slots } = protectLiterals(raw.trim(), style);
    const match = /^\}\s*(\S.*)$/.exec(bare);
    const rest = match?.[1];
    // Only a word can start a new statement. Punctuation (`}()`, `} = obj`,
    // `});`, `}.then`) and binding words (`} as const`, `} from 'x'`) belong
    // to the brace.
    const firstWord = rest ? /^[A-Za-z_$][\w$]*/.exec(rest)?.[0] : undefined;
    if (!rest || !firstWord || BRACE_BOUND_WORDS.has(firstWord)) {
      out.push(raw);
      continue;
    }
    out.push(`${indent}}`, `${indent}${restoreLiterals(rest, slots)}`);
  }
  return out.join('\n');
}

/** Expand inline blocks; repeat until stable (handles `} else {` chains on one line). */
function expandInlineBracesStable(source: string, unit: string, style: StyleLang): string {
  let prev = '';
  let cur = source;
  // The cap keeps a rewrite that never settles (pathological pasted input) from
  // hanging the format keystroke; real code converges in a handful of passes.
  for (let pass = 0; cur !== prev && pass < 64; pass++) {
    prev = cur;
    cur = splitAfterClosingBrace(expandInlineBraces(splitElseChains(cur), unit, style), style);
  }
  return cur;
}

/**
 * Walk through each line; if a line has `{ body }` inline AND the head looks
 * like a block opener, split it across multiple lines.
 *
 * Protects string literals so braces inside strings are ignored.
 */
function expandInlineBraces(source: string, unit: string, style: StyleLang): string {
  const out: string[] = [];
  const indentUnit = safeIndentUnit(unit);

  for (const raw of sourceLines(source)) {
    const trimmed = raw.trim();
    if (!trimmed) {
      out.push('');
      continue;
    }

    const indent = raw.slice(0, raw.length - raw.trimStart().length);
    const { bare, slots } = protectLiterals(trimmed, style);

    // Find the first `{` not inside a string/comment
    const braceIdx = bare.indexOf('{');
    if (braceIdx === -1) {
      out.push(indent + restoreLiterals(bare, slots));
      continue;
    }

    const headBare = bare.slice(0, braceIdx);
    const headRestored = restoreLiterals(headBare, slots);

    // Tail is everything after the opening `{`
    const tailBare = bare.slice(braceIdx + 1).trim();
    const tailRestored = restoreLiterals(tailBare, slots);

    // Empty body or just closing brace – keep as-is
    if (!tailBare || tailBare === '}') {
      out.push(indent + restoreLiterals(bare, slots));
      continue;
    }

    // Don't expand composite literals
    if (!shouldExpandBlock(headRestored)) {
      out.push(indent + restoreLiterals(bare, slots));
      continue;
    }

    // Split: head {, body lines, }
    out.push(`${indent}${headRestored.trimEnd()} {`);

    const inner = indentUnit;
    if (tailBare.endsWith('}')) {
      // Inline block with closing: split `tailBare` on `;` BEFORE restoring
      // protected string/comment literals so semicolons inside strings stay intact.
      const bodyBare = tailBare.slice(0, -1).trim();
      const stmts = bodyBare
        .split(';')
        .map((st) => restoreLiterals(st.trim(), slots))
        .filter(Boolean);
      const hadTrailingSemi = bodyBare.trimEnd().endsWith(';');
      for (let i = 0; i < stmts.length; i++) {
        const semi = i < stmts.length - 1 || hadTrailingSemi ? ';' : '';
        out.push(`${indent}${inner}${stmts[i] ?? ''}${semi}`);
      }
      out.push(`${indent}}`);
    } else {
      // Partial (no closing brace yet) – just put rest on next line
      out.push(`${indent}${inner}${tailRestored}`);
    }
  }

  return out.join('\n');
}

// ─── Brace-aware indentation ────────────────────────────────────────────────

/**
 * Re-indent `source` purely from `{}` depth — robust for partial / incomplete
 * code where the language service cannot build a full syntax tree.
 *
 * Only `{` and `}` affect depth; `(`, `)`, `[`, `]` are intentionally ignored
 * so that multi-line function signatures and slice types don't skew depth.
 *
 * String/comment literals are protected before counting to avoid braces
 * inside strings from corrupting the depth counter.
 */
export function braceFormat(source: string, unit: string, style?: StyleLang): string {
  const indentUnit = safeIndentUnit(unit);
  const makeIndent = (d: number) => (indentUnit === '\t' ? '\t'.repeat(d) : indentUnit.repeat(d));
  let depth = 0;
  const out: string[] = [];

  for (const raw of sourceLines(source)) {
    const trimmed = raw.trim();
    if (!trimmed) {
      out.push('');
      continue;
    }

    // Count only `{}` (not `()[]`) after masking literals
    const { bare } = protectLiterals(trimmed, style);
    let opens = 0;
    let closes = 0;
    for (const ch of bare) {
      if (ch === '{') opens++;
      else if (ch === '}') closes++;
    }

    // A line starting with `}` decrements BEFORE we write it
    const startsClose = bare.trimStart().startsWith('}');
    if (startsClose && depth > 0) depth--;

    out.push(makeIndent(depth) + trimmed);

    // Net change after writing: opens minus closes, but the leading `}`
    // was already subtracted above so add it back into the accounting
    depth = Math.max(0, depth + opens - closes + (startsClose ? 1 : 0));
  }

  return out.join('\n');
}

// ─── Trailing cleanup ───────────────────────────────────────────────────────

function trimTrailingLines(text: string): string {
  const lines = text
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((l) => l.replace(/\s+$/, ''));
  let end = lines.length;
  while (end > 0 && (lines[end - 1] ?? '') === '') end--;
  return lines.slice(0, end).join('\n');
}

// ─── Public API ─────────────────────────────────────────────────────────────

/**
 * Apply spacing normalization to every line WITHOUT changing indentation.
 * Used as a final pass after a language-service indent to clean up any
 * spacing issues introduced by the indenter.
 */
export function applySpacingOnly(source: string, lang?: string): string {
  const style = styleLangFromId(lang);
  return keepingMultilineStrings(source, lang, (masked) =>
    trimTrailingLines(spaceLines(masked, style)),
  );
}

/**
 * Full formatting pass: spacing → inline-brace expansion → re-indent from `{}` depth
 * → strip blank lines inside function bodies → trim.
 *
 * For Python, spacing + inner-blank densify only (indentation is significant).
 */
export function formatCompleteSource(source: string, lang?: string): string {
  return keepingMultilineStrings(source, lang, (masked) => formatMaskedSource(masked, lang));
}

function formatMaskedSource(source: string, lang?: string): string {
  const style = styleLangFromId(lang);
  const unit = indentUnitForLang(lang);

  // Python: only normalize spacing + densify bodies, never touch indentation
  if (style === 'python') {
    const spaced = spaceLines(source, style);
    return trimTrailingLines(stripInnerBlankLines(spaced, lang));
  }

  // 1. Normalize spacing on every line
  const spaced = spaceLines(source, style);

  // 2. Expand inline `{ stmt }` blocks (stable pass handles `} else {` chains)
  const expanded = expandInlineBracesStable(spaced, unit, style);

  // 3. Re-indent from brace depth
  const indented = braceFormat(expanded, unit, style);

  // 4. Drop blank separators inside function/method bodies
  return trimTrailingLines(stripInnerBlankLines(indented, lang));
}
