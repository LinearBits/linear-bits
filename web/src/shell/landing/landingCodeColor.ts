export type LandingCodeLang = 'go' | 'python' | 'java' | 'typescript';

export type LandingCodeKind = 'kw' | 'fn' | 'type' | 'num' | 'str' | 'com' | 'op' | 'punct' | 'txt';

export interface LandingCodeToken {
  readonly kind: LandingCodeKind;
  readonly text: string;
}

const KEYWORDS: Record<LandingCodeLang, ReadonlySet<string>> = {
  go: new Set([
    'break',
    'case',
    'chan',
    'const',
    'continue',
    'default',
    'defer',
    'else',
    'fallthrough',
    'for',
    'func',
    'go',
    'goto',
    'if',
    'import',
    'interface',
    'map',
    'package',
    'range',
    'return',
    'select',
    'struct',
    'switch',
    'type',
    'var',
    'nil',
    'true',
    'false',
    'iota',
  ]),
  python: new Set([
    'and',
    'as',
    'assert',
    'async',
    'await',
    'break',
    'class',
    'continue',
    'def',
    'del',
    'elif',
    'else',
    'except',
    'finally',
    'for',
    'from',
    'global',
    'if',
    'import',
    'in',
    'is',
    'lambda',
    'nonlocal',
    'not',
    'or',
    'pass',
    'raise',
    'return',
    'try',
    'while',
    'with',
    'yield',
    'None',
    'True',
    'False',
  ]),
  java: new Set([
    'abstract',
    'assert',
    'boolean',
    'break',
    'byte',
    'case',
    'catch',
    'char',
    'class',
    'const',
    'continue',
    'default',
    'do',
    'double',
    'else',
    'enum',
    'extends',
    'final',
    'finally',
    'float',
    'for',
    'if',
    'implements',
    'import',
    'instanceof',
    'int',
    'interface',
    'long',
    'native',
    'new',
    'package',
    'private',
    'protected',
    'public',
    'return',
    'short',
    'static',
    'strictfp',
    'super',
    'switch',
    'synchronized',
    'this',
    'throw',
    'throws',
    'transient',
    'try',
    'void',
    'volatile',
    'while',
    'null',
    'true',
    'false',
  ]),
  typescript: new Set([
    'as',
    'async',
    'await',
    'break',
    'case',
    'catch',
    'class',
    'const',
    'continue',
    'default',
    'do',
    'else',
    'enum',
    'export',
    'extends',
    'false',
    'finally',
    'for',
    'from',
    'function',
    'if',
    'implements',
    'import',
    'in',
    'instanceof',
    'interface',
    'let',
    'new',
    'null',
    'of',
    'readonly',
    'return',
    'switch',
    'this',
    'throw',
    'true',
    'try',
    'type',
    'typeof',
    'undefined',
    'var',
    'void',
    'while',
  ]),
};

const TYPES: Record<LandingCodeLang, ReadonlySet<string>> = {
  go: new Set([
    'bool',
    'byte',
    'error',
    'float32',
    'float64',
    'int',
    'int32',
    'int64',
    'rune',
    'string',
    'uint',
    'uint64',
  ]),
  python: new Set(['bool', 'dict', 'float', 'int', 'list', 'set', 'str', 'tuple']),
  java: new Set([
    'ArrayDeque',
    'ArrayList',
    'Boolean',
    'HashMap',
    'Integer',
    'List',
    'Map',
    'Object',
    'Queue',
    'String',
    'TreeNode',
  ]),
  typescript: new Set([
    'Array',
    'Map',
    'Promise',
    'Record',
    'Set',
    'TreeNode',
    'any',
    'boolean',
    'never',
    'number',
    'object',
    'string',
    'unknown',
  ]),
};

/** Strings and comments match before words so `#`, `//`, or quotes inside literals stay safe. */
const SCAN =
  /`(?:\\[\s\S]|[^\\`])*`?|"""[\s\S]*?(?:"""|$)|'''[\s\S]*?(?:'''|$)|"(?:\\.|[^"\\\n])*"?|'(?:\\.|[^'\\\n])*'?|\/\/[^\n]*|#[^\n]*|\b(?:0[xX][\da-fA-F_]+|\d[\d_]*(?:\.\d[\d_]*)?(?:[eE][+-]?\d+)?)\b|[A-Za-z_]\w*|:=|===|!==|==|!=|<=|>=|=>|->|\+\+|--|\+=|-=|\*\*|\/\/|&&|\|\||[-+*/%=<>!&|^~?]+|[\[\]{}().,;:]/g;

function classify(
  text: string,
  code: string,
  after: number,
  lang: LandingCodeLang,
): LandingCodeKind {
  if (text.startsWith('//') || text.startsWith('#')) return 'com';
  if (text.startsWith('"') || text.startsWith("'") || text.startsWith('`')) return 'str';
  if (/^(?:\d|0[xX])/.test(text)) return 'num';
  if (/^[A-Za-z_]/.test(text)) {
    if (KEYWORDS[lang].has(text)) return 'kw';
    if (/^\s*\(/.test(code.slice(after))) return 'fn';
    if (TYPES[lang].has(text) || /^[A-Z][A-Za-z0-9_]*$/.test(text)) return 'type';
    return 'txt';
  }
  if (/^[\[\]{}().,;:]$/.test(text)) return 'punct';
  return 'op';
}

/** Split a landing snippet into syntax tokens while preserving every character verbatim. */
export function highlightLandingCode(code: string, lang: LandingCodeLang): LandingCodeToken[] {
  const tokens: LandingCodeToken[] = [];
  let at = 0;
  for (const match of code.matchAll(SCAN)) {
    const text = match[0];
    if (!text) continue;
    const index = match.index;
    if (index > at) tokens.push({ kind: 'txt', text: code.slice(at, index) });
    tokens.push({ kind: classify(text, code, index + text.length, lang), text });
    at = index + text.length;
  }
  if (at < code.length) tokens.push({ kind: 'txt', text: code.slice(at) });
  return tokens;
}
