export type HeroCodeLang = 'go' | 'python' | 'java';

export type HeroCodeKind = 'kw' | 'fn' | 'type' | 'num' | 'str' | 'com' | 'op' | 'punct' | 'txt';

export interface HeroCodeToken {
  kind: HeroCodeKind;
  text: string;
}

const KEYWORDS: Record<HeroCodeLang, ReadonlySet<string>> = {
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
};

const TYPES: Record<HeroCodeLang, ReadonlySet<string>> = {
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
  java: new Set(['Boolean', 'Integer', 'List', 'Map', 'Object', 'String']),
};

/** Strings and comments before words, so a `#` or quote inside them stays literal. */
const SCAN =
  /`(?:\\[\s\S]|[^\\`])*`?|"""[\s\S]*?(?:"""|$)|'''[\s\S]*?(?:'''|$)|"(?:\\.|[^"\\\n])*"?|'(?:\\.|[^'\\\n])*'?|\/\/[^\n]*|#[^\n]*|\b(?:0[xX][\da-fA-F_]+|\d[\d_]*(?:\.\d[\d_]*)?(?:[eE][+-]?\d+)?)\b|[A-Za-z_]\w*|:=|==|!=|<=|>=|->|\+\+|--|\+=|-=|\*\*|&&|\|\||[-+*/%=<>!&|^~]+|[\[\]{}().,;:]/g;

function classify(text: string, code: string, after: number, lang: HeroCodeLang): HeroCodeKind {
  if (text.startsWith('//') || text.startsWith('#')) return 'com';
  if (text.startsWith('"') || text.startsWith("'") || text.startsWith('`')) return 'str';
  if (/^(?:\d|0[xX])/.test(text)) return 'num';
  if (/^[A-Za-z_]/.test(text)) {
    if (KEYWORDS[lang].has(text)) return 'kw';
    if (/^\s*\(/.test(code.slice(after))) return 'fn';
    if (TYPES[lang].has(text) || (lang !== 'python' && /^[A-Z]/.test(text))) return 'type';
    return 'txt';
  }
  if (/^[\[\]{}().,;:]$/.test(text)) return 'punct';
  return 'op';
}

/** Split a hero snippet into tokens the Code Studio preview can color. */
export function highlightHeroCode(code: string, lang: HeroCodeLang): HeroCodeToken[] {
  const tokens: HeroCodeToken[] = [];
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
