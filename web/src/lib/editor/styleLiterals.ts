import { normalizeEditorLanguage } from './languageAliases';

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

export function protectLiterals(
  line: string,
  style?: StyleLang,
): { bare: string; slots: string[] } {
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

export function restoreLiterals(bare: string, slots: string[]): string {
  if (slots.length === 0) return bare;
  return (
    bare
      // eslint-disable-next-line no-control-regex -- placeholder tokens use NUL delimiters
      .replace(/\x00(\d+)\x00/g, (_, i) => slots[Number(i)] ?? '')
      // eslint-disable-next-line no-control-regex -- number placeholders use SOH delimiters
      .replace(/0\x01(\d+)\x010/g, (_, i) => slots[Number(i)] ?? '')
  );
}
