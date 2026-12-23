import type { IdeaNote } from './ideaBoardDocument';

// ---------------------------------------------------------------------------
// Languages
// ---------------------------------------------------------------------------

export const CODE_LANGUAGES = [
  { id: 'java', label: 'Java', short: 'JAVA', ext: 'java' },
  { id: 'python', label: 'Python', short: 'PY', ext: 'py' },
  { id: 'go', label: 'Go', short: 'GO', ext: 'go' },
  { id: 'typescript', label: 'TypeScript', short: 'TS', ext: 'ts' },
  { id: 'javascript', label: 'JavaScript', short: 'JS', ext: 'js' },
  { id: 'cpp', label: 'C++', short: 'C++', ext: 'cpp' },
  { id: 'c', label: 'C', short: 'C', ext: 'c' },
  { id: 'csharp', label: 'C#', short: 'C#', ext: 'cs' },
  { id: 'rust', label: 'Rust', short: 'RS', ext: 'rs' },
  { id: 'kotlin', label: 'Kotlin', short: 'KT', ext: 'kt' },
  { id: 'swift', label: 'Swift', short: 'SWIFT', ext: 'swift' },
  { id: 'ruby', label: 'Ruby', short: 'RB', ext: 'rb' },
  { id: 'sql', label: 'SQL', short: 'SQL', ext: 'sql' },
  { id: 'bash', label: 'Shell', short: 'SH', ext: 'sh' },
  { id: 'json', label: 'JSON', short: 'JSON', ext: 'json' },
  { id: 'text', label: 'Plain text', short: 'TXT', ext: 'txt' },
] as const;

export type CodeLanguageId = (typeof CODE_LANGUAGES)[number]['id'];
type CodeLanguage = (typeof CODE_LANGUAGES)[number];

export const DEFAULT_CODE_LANGUAGE: CodeLanguageId = 'java';

const LANGUAGE_ALIASES: Record<string, CodeLanguageId> = {
  ts: 'typescript',
  tsx: 'typescript',
  js: 'javascript',
  jsx: 'javascript',
  py: 'python',
  python3: 'python',
  'c++': 'cpp',
  cc: 'cpp',
  cs: 'csharp',
  'c#': 'csharp',
  golang: 'go',
  rs: 'rust',
  kt: 'kotlin',
  rb: 'ruby',
  sh: 'bash',
  shell: 'bash',
  zsh: 'bash',
  txt: 'text',
  plain: 'text',
  plaintext: 'text',
};

export function languageInfo(language: string): CodeLanguage {
  const key = language.trim().toLowerCase();
  const id = LANGUAGE_ALIASES[key] ?? key;
  return CODE_LANGUAGES.find((lang) => lang.id === id) ?? CODE_LANGUAGES[0];
}

export function codeLanguageOf(note: Pick<IdeaNote, 'language'>): string {
  return note.language ? languageInfo(note.language).id : DEFAULT_CODE_LANGUAGE;
}

// ---------------------------------------------------------------------------
// Syntax: a tiny scanner (comments, strings, numbers, words) — no grammar,
// no bundle cost. Good enough to read code at a glance on a board.
// ---------------------------------------------------------------------------

interface CodeSyntax {
  line?: '//' | '#' | '--';
  block?: true;
  triple?: true;
  backtick?: true;
  /** `'x'` is a one-character literal (C family, Rust) — keeps `'a` lifetimes plain. */
  char?: true;
  nocase?: true;
  /** Indent unit when the code gives no hint. */
  indent: string;
  keywords: string;
  literals: string;
}

const C_FLOW = 'if else for while do switch case default break continue return';
const C_LIKE = { line: '//', block: true } as const;

const SYNTAX: Record<CodeLanguageId, CodeSyntax> = {
  typescript: {
    ...C_LIKE,
    backtick: true,
    indent: '  ',
    keywords: `${C_FLOW} const let var function new class extends implements interface type enum import export from as async await yield try catch finally throw typeof instanceof in of keyof readonly public private protected static abstract declare namespace void this super get set satisfies infer is delete`,
    literals: 'true false null undefined NaN Infinity',
  },
  javascript: {
    ...C_LIKE,
    backtick: true,
    indent: '  ',
    keywords: `${C_FLOW} const let var function new class extends import export from as async await yield try catch finally throw typeof instanceof in of delete void this super static get set`,
    literals: 'true false null undefined NaN Infinity',
  },
  python: {
    line: '#',
    triple: true,
    indent: '    ',
    keywords:
      'def class return if elif else for while in not and or is import from as with try except finally raise pass break continue lambda yield global nonlocal assert del async await match case self',
    literals: 'True False None',
  },
  java: {
    ...C_LIKE,
    triple: true,
    char: true,
    indent: '    ',
    keywords: `${C_FLOW} public private protected static final abstract class interface enum extends implements new try catch finally throw throws import package this super void int long short byte char boolean float double var instanceof synchronized record`,
    literals: 'true false null',
  },
  cpp: {
    ...C_LIKE,
    char: true,
    indent: '    ',
    keywords: `${C_FLOW} auto bool catch char class const constexpr delete double enum explicit extern float friend inline int long namespace new noexcept operator private protected public short signed sizeof static struct template this throw try typedef typename union unsigned using virtual void volatile include define pragma`,
    literals: 'true false nullptr NULL',
  },
  c: {
    ...C_LIKE,
    char: true,
    indent: '    ',
    keywords: `${C_FLOW} auto char const double enum extern float goto inline int long register short signed sizeof static struct typedef union unsigned void volatile include define`,
    literals: 'NULL true false',
  },
  csharp: {
    ...C_LIKE,
    char: true,
    indent: '    ',
    keywords: `${C_FLOW} using namespace class struct interface enum public private protected internal static readonly const new foreach in try catch finally throw var void int long string bool double float char object this base async await override virtual abstract sealed get set out ref params is as yield`,
    literals: 'true false null',
  },
  go: {
    ...C_LIKE,
    backtick: true,
    char: true,
    indent: '\t',
    keywords: `${C_FLOW} package import func range go defer select chan map struct interface type var const fallthrough`,
    literals: 'true false nil iota',
  },
  rust: {
    ...C_LIKE,
    char: true,
    indent: '    ',
    keywords:
      'fn let mut pub use mod struct enum impl trait for in while loop if else match return break continue as ref move self Self where type const static unsafe async await dyn crate super',
    literals: 'true false None Some Ok Err',
  },
  kotlin: {
    ...C_LIKE,
    triple: true,
    char: true,
    indent: '    ',
    keywords:
      'fun val var class object interface data sealed open override private public protected internal return if else when for while do in is as try catch finally throw import package this super companion init lateinit suspend break continue',
    literals: 'true false null',
  },
  swift: {
    ...C_LIKE,
    triple: true,
    indent: '    ',
    keywords:
      'func let var class struct enum protocol extension return if else guard for in while repeat switch case default break continue import self Self init deinit try catch throw throws defer where as is inout static private public internal fileprivate mutating',
    literals: 'true false nil',
  },
  ruby: {
    line: '#',
    indent: '  ',
    keywords:
      'def end class module if elsif else unless while until for in do return yield begin rescue ensure raise require include attr_accessor attr_reader self then case when and or not next break',
    literals: 'true false nil',
  },
  sql: {
    line: '--',
    block: true,
    nocase: true,
    indent: '  ',
    keywords:
      'select from where and or not insert into values update set delete create table drop alter join left right inner outer full cross on group by order having limit offset as distinct union all count sum avg min max case when then else end in is like between exists primary key foreign references index with over partition asc desc',
    literals: 'true false null',
  },
  bash: {
    line: '#',
    indent: '  ',
    keywords:
      'if then else elif fi for in do done while until case esac function return local export echo exit set unset source read shift',
    literals: 'true false',
  },
  json: { indent: '  ', keywords: '', literals: 'true false null' },
  text: { indent: '  ', keywords: '', literals: '' },
};

const BLOCK_COMMENT = /\/\*[\s\S]*?(?:\*\/|$)/.source;
const LINE_COMMENT = { '//': /\/\/[^\n]*/.source, '#': /#[^\n]*/.source, '--': /--[^\n]*/.source };
const TRIPLE_STRING = /"""[\s\S]*?(?:"""|$)|'''[\s\S]*?(?:'''|$)/.source;
const BACKTICK_STRING = /`(?:\\[\s\S]|[^\\`])*`?/.source;
const DOUBLE_STRING = /"(?:\\.|[^"\\\n])*"?/.source;
const SINGLE_STRING = /'(?:\\.|[^'\\\n])*'?/.source;
const CHAR_LITERAL = /'(?:\\[^'\n]{1,8}|[^'\\\n])'/.source;
const NUMBER = /\b(?:0[xXbBoO][\da-fA-F_]+|\d[\d_]*(?:\.\d[\d_]*)?(?:[eE][+-]?\d+)?)[a-zA-Z]{0,3}\b/
  .source;
const WORD = /[A-Za-z_$][\w$]*/.source;

type CodeTokenKind = 'kw' | 'str' | 'com' | 'num' | 'lit' | 'type' | 'fn' | 'txt';
export interface CodeToken {
  t: CodeTokenKind;
  v: string;
}

interface Scanner {
  re: RegExp;
  keywords: Set<string>;
  literals: Set<string>;
  nocase: boolean;
}

function buildScanner(id: CodeLanguageId): Scanner {
  const syntax = SYNTAX[id];
  const comments = [syntax.block ? BLOCK_COMMENT : '', syntax.line ? LINE_COMMENT[syntax.line] : '']
    .filter(Boolean)
    .join('|');
  const strings = [
    syntax.triple ? TRIPLE_STRING : '',
    syntax.backtick ? BACKTICK_STRING : '',
    DOUBLE_STRING,
    syntax.char ? CHAR_LITERAL : SINGLE_STRING,
  ]
    .filter(Boolean)
    .join('|');
  const words = (list: string) => new Set(list.split(/\s+/).filter(Boolean));
  return {
    re: new RegExp(`(${comments || '(?!)'})|(${strings})|(${NUMBER})|(${WORD})`, 'g'),
    keywords: words(syntax.keywords),
    literals: words(syntax.literals),
    nocase: !!syntax.nocase,
  };
}

const scanners: ReadonlyMap<CodeLanguageId, Scanner> = new Map(
  (Object.keys(SYNTAX) as CodeLanguageId[]).map((id) => [id, buildScanner(id)] as const),
);

function scannerFor(id: CodeLanguageId): Scanner {
  return scanners.get(id)!;
}

/** Split code into lines of coloured tokens (adjacent same-kind runs merged). */
export function highlightCode(code: string, language: string): CodeToken[][] {
  let line: CodeToken[] = [];
  const lines: CodeToken[][] = [line];
  const push = (t: CodeTokenKind, value: string) => {
    if (!value) return;
    if (!value.includes('\n')) {
      const last = line[line.length - 1];
      if (last && last.t === t) last.v += value;
      else line.push({ t, v: value });
      return;
    }
    const parts = value.split('\n');
    for (let index = 0; index < parts.length; index++) {
      if (index > 0) {
        line = [];
        lines.push(line);
      }
      const part = parts[index]!;
      if (!part) continue;
      const last = line[line.length - 1];
      if (last && last.t === t) last.v += part;
      else line.push({ t, v: part });
    }
  };
  const id = languageInfo(language).id;
  if (id === 'text') {
    push('txt', code);
    return lines;
  }
  const { re, keywords, literals, nocase } = scannerFor(id);
  re.lastIndex = 0;
  let at = 0;
  for (let match = re.exec(code); match; match = re.exec(code)) {
    const text = match[0];
    if (!text) {
      re.lastIndex += 1;
      continue;
    }
    if (match.index > at) push('txt', code.slice(at, match.index));
    let kind: CodeTokenKind;
    if (match[1] !== undefined) kind = 'com';
    else if (match[2] !== undefined) kind = 'str';
    else if (match[3] !== undefined) kind = 'num';
    else {
      const word = nocase ? text.toLowerCase() : text;
      kind = keywords.has(word)
        ? 'kw'
        : literals.has(word)
          ? 'lit'
          : code.charAt(re.lastIndex) === '('
            ? 'fn'
            : /^[A-Z]\w*[a-z]/.test(text)
              ? 'type'
              : 'txt';
    }
    push(kind, text);
    at = re.lastIndex;
  }
  if (at < code.length) push('txt', code.slice(at));
  return lines;
}

/** Best guess at the language of pasted code; null when unsure. */
export function detectCodeLanguage(code: string): CodeLanguageId | null {
  const src = code.trim();
  if (!src) return null;
  if (/^[[{]/.test(src)) {
    try {
      JSON.parse(src);
      return 'json';
    } catch {
      // not JSON — keep looking
    }
  }
  if (/^#!.*\b(?:ba|z)?sh\b/.test(src)) return 'bash';
  if (/#include\s*[<"]/.test(src))
    return /\bstd::|\bcout\b|\bvector\s*<|#include\s*<(?:iostream|vector|string|algorithm|unordered_\w+|map|set|queue|stack)>/.test(
      src,
    )
      ? 'cpp'
      : 'c';
  if (/\bstd::|\busing namespace std\b|^\s*(?:public|private|protected):\s*$/m.test(src))
    return 'cpp';
  if (/\bfn\s+\w+\s*(?:<[^>]*>)?\s*\(|\blet\s+mut\b|\bprintln!\(/.test(src)) return 'rust';
  if (/\bfun\s+(?:<[^>]*>\s*)?[\w.]+\s*\(/.test(src)) return 'kotlin';
  const func = /\bfunc\s+(?:\([^)]*\)\s*)?\w+\s*(?:<[^>]*>)?\(([^)]*)\)/.exec(src);
  if (func) return (func[1] ?? '').includes(':') || /->/.test(src) ? 'swift' : 'go';
  if (/^\s*package\s+\w+\s*$/m.test(src) || /\bfmt\.\w+\(/.test(src)) return 'go';
  if (
    /^\s*(?:async\s+)?def\s+\w+\s*\(.*\)\s*(?:->\s*[^:]+)?:\s*(?:#.*)?$/m.test(src) ||
    /^\s*class\s+\w+(?:\([^)]*\))?:\s*$/m.test(src) ||
    /^\s*elif\b.*:\s*$/m.test(src)
  )
    return 'python';
  if (/^\s*def\s+[\w.]+[?!]?/m.test(src) && /^\s*end\s*$/m.test(src)) return 'ruby';
  if (
    /\busing System\b|\bConsole\.Write|\{\s*get;|\bstring\s+\w+\s*[=;,)]/.test(src) ||
    /\b(?:public|private|protected|internal)\s+(?:(?:static|override|virtual)\s+)*[\w<>[\],]+\s+[A-Z]\w*\s*\(/.test(
      src,
    )
  )
    return 'csharp';
  if (
    /\bSystem\.out\.|\b(?:public|private|protected)\s+(?:static\s+)?(?:final\s+)?(?:class|interface|enum|record|void|int|long|double|boolean|char|String|List|Map)\b/.test(
      src,
    )
  )
    return 'java';
  if (
    /^\s*(?:select\s[\s\S]+?\sfrom\s|insert\s+into\s|update\s+\w+\s+set\s|delete\s+from\s|create\s+(?:table|index|view|unique)\s|with\s+\w+\s+as\s*\()/i.test(
      src,
    )
  )
    return 'sql';
  if (
    /\b(?:interface|type)\s+\w+(?:<[^>]*>)?\s*(?:=|\{|extends)/.test(src) ||
    /[\w)\]]\??\s*:\s*(?:number|string|boolean|void|any|unknown|never|bigint|Record<|Array<|Map<|Set<|Promise<)/.test(
      src,
    ) ||
    /\bas const\b/.test(src)
  )
    return 'typescript';
  if (/\b(?:const|let|var)\s+[\w{[]|\bfunction\b|=>|\bconsole\.\w+\(|\brequire\(/.test(src))
    return 'javascript';
  if (/^\s*(?:echo|export|cd|sudo|npm|npx|pnpm|yarn|git|curl|ls|mkdir|rm|cat|grep)\s/m.test(src))
    return 'bash';
  return null;
}

export function lineComment(language: string): string | null {
  return SYNTAX[languageInfo(language).id].line ?? null;
}

export function defaultIndentFor(language: string): string {
  return SYNTAX[languageInfo(language).id].indent;
}
