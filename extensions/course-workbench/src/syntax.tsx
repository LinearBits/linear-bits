import { Fragment, type ReactNode } from 'react';

type TokenKind =
  | 'plain'
  | 'comment'
  | 'string'
  | 'number'
  | 'keyword'
  | 'type'
  | 'fn'
  | 'operator'
  | 'punct';

const TOKEN_COLOR: Readonly<Record<TokenKind, string | undefined>> = {
  plain: undefined,
  comment: 'var(--code-token-comment)',
  string: 'var(--code-token-string)',
  number: 'var(--code-token-number)',
  keyword: 'var(--code-token-keyword)',
  type: 'var(--code-token-type)',
  fn: 'var(--code-token-function)',
  operator: 'var(--code-token-operator)',
  punct: 'var(--code-token-punctuation)',
};

const KEYWORDS = new Set([
  // Shared / Go / Java / JS / Python
  'abstract',
  'and',
  'append',
  'as',
  'async',
  'await',
  'bool',
  'boolean',
  'break',
  'byte',
  'cap',
  'case',
  'catch',
  'chan',
  'char',
  'class',
  'const',
  'continue',
  'def',
  'default',
  'defer',
  'delete',
  'do',
  'double',
  'elif',
  'else',
  'enum',
  'except',
  'export',
  'extends',
  'false',
  'False',
  'final',
  'finally',
  'float',
  'for',
  'from',
  'func',
  'function',
  'go',
  'if',
  'implements',
  'import',
  'in',
  'int',
  'int32',
  'int64',
  'interface',
  'is',
  'lambda',
  'len',
  'let',
  'long',
  'make',
  'map',
  'max',
  'min',
  'new',
  'nil',
  'None',
  'not',
  'null',
  'or',
  'package',
  'pass',
  'private',
  'protected',
  'public',
  'raise',
  'range',
  'record',
  'return',
  'rune',
  'select',
  'self',
  'short',
  'static',
  'string',
  'struct',
  'super',
  'switch',
  'this',
  'throw',
  'throws',
  'true',
  'True',
  'try',
  'type',
  'var',
  'void',
  'while',
  'with',
  'yield',
  // SQL keywords
  'SELECT',
  'FROM',
  'WHERE',
  'JOIN',
  'LEFT',
  'RIGHT',
  'INNER',
  'ON',
  'GROUP',
  'ORDER',
  'BY',
  'LIMIT',
  'OFFSET',
  'INSERT',
  'INTO',
  'VALUES',
  'UPDATE',
  'SET',
  'DELETE',
  'CREATE',
  'TABLE',
  'INDEX',
  'BEGIN',
  'COMMIT',
  'ROLLBACK',
  'AS',
  'AND',
  'OR',
  'NOT',
  'NULL',
  'DESC',
  'ASC',
]);

// Single ordered scanner covers comments, strings, numbers, identifiers, operators, and punctuation.
const TOKEN_RE =
  /(\/\/[^\n]*|\/\*[\s\S]*?\*\/|#[^\n]*)|(`(?:\\.|[^`\\])*`|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*')|(\b0x[0-9a-fA-F_]+\b|\b\d[\d_]*(?:\.\d[\d_]*)?(?:[eE][+-]?\d+)?\b)|(\b[A-Za-z_][A-Za-z0-9_]*\b)|(:=|->|==|!=|<=|>=|&&|\|\||<<|>>|\+=|-=|\*=|\/=|=>|[+\-*/%=&|^!<>~:?])|([()[\]{}.,;])/g;

interface Token {
  readonly kind: TokenKind;
  readonly text: string;
}

export function tokenizeCode(code: string): readonly Token[] {
  const tokens: Token[] = [];
  let cursor = 0;
  TOKEN_RE.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = TOKEN_RE.exec(code)) !== null) {
    if (match.index > cursor) {
      tokens.push({ kind: 'plain', text: code.slice(cursor, match.index) });
    }
    const text = match[0];
    let kind: TokenKind = 'plain';
    if (match[1]) kind = 'comment';
    else if (match[2]) kind = 'string';
    else if (match[3]) kind = 'number';
    else if (match[4]) {
      const nextChar = code[TOKEN_RE.lastIndex];
      if (KEYWORDS.has(text)) kind = 'keyword';
      else if (nextChar === '(') kind = 'fn';
      else if (/^[A-Z][A-Za-z0-9_]*$/.test(text) && !/^[A-Z0-9_]{2,}$/.test(text)) kind = 'type';
      else kind = 'plain';
    } else if (match[5]) kind = 'operator';
    else if (match[6]) kind = 'punct';
    tokens.push({ kind, text });
    cursor = TOKEN_RE.lastIndex;
  }
  if (cursor < code.length) {
    tokens.push({ kind: 'plain', text: code.slice(cursor) });
  }
  return tokens;
}

/**
 * Renders syntax-highlighted code using LinearBits' theme `--code-token-*` variables,
 * adapting seamlessly across dark mode, light mode, and custom presets.
 */
export function HighlightedCode({ code }: { readonly code: string }): ReactNode {
  const tokens = tokenizeCode(code);
  return (
    <>
      {tokens.map((token, index) => {
        const color = TOKEN_COLOR[token.kind];
        if (!color) return <Fragment key={index}>{token.text}</Fragment>;
        return (
          <span
            key={index}
            style={{ color }}
            className={token.kind === 'comment' ? 'italic' : undefined}
          >
            {token.text}
          </span>
        );
      })}
    </>
  );
}
