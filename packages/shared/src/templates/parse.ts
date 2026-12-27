/**
 * The template language, kept small on purpose:
 *
 *   {{company}}                      a variable
 *   {{company | upper}}              a filter; `{{name | default: "there"}}` for a fallback
 *   {{#if date}} … {{else}} … {{/if}}   shown only when the value is there
 *   {{#if tone is "warm"}} … {{/if}}    or only for one answer; `is not` reverses it
 *   [[your own detail]]              an older way to write a variable, by its label
 *   \{{not a variable}}              printed as it is
 *
 * Parsing never throws: text that is not a valid tag stays as text, and
 * `templateProblems` names what is wrong so an editor can show it.
 */
export interface TemplateFilterCall {
  readonly name: string;
  readonly args: readonly string[];
}

export interface TemplateCondition {
  readonly key: string;
  readonly negate: boolean;
  readonly equals?: string | undefined;
}

export type TemplateNode =
  | { readonly kind: 'text'; readonly text: string }
  | {
      readonly kind: 'variable';
      readonly key: string;
      readonly label: string;
      readonly filters: readonly TemplateFilterCall[];
      /** The tag as written, so a missing value can be put back unchanged. */
      readonly raw: string;
    }
  | {
      readonly kind: 'if';
      readonly condition: TemplateCondition;
      readonly then: readonly TemplateNode[];
      readonly otherwise: readonly TemplateNode[];
      /** The closing tag stood alone on its line, and took the line break with it. */
      readonly ownLine?: boolean;
    };

export type TemplateProblemCode = 'unclosed-if' | 'stray-tag' | 'bad-tag' | 'unknown-filter';

export interface TemplateProblem {
  readonly code: TemplateProblemCode;
  readonly message: string;
  readonly tag: string;
}

const TAG = /\\?\{\{([^{}\n]*)\}\}|\[\[([^[\]\n]+)\]\]/g;
const PLAIN_KEY = /^[A-Za-z_][\w.-]*$/;
/** The comparison in `tone is not "warm"`. It starts at one space, so a long run of them stays cheap. */
const COMPARISON = /\s(is\s+not|is|!=|==?)\s+/i;

/** `Start date` and `[[start date]]` both name the variable `start_date`. */
export function templateKey(name: string): string {
  const trimmed = name.trim();
  if (PLAIN_KEY.test(trimmed)) return trimmed;
  return trimmed
    .normalize('NFKD')
    .replace(/\p{M}+/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '_')
    .replace(/^_+|_+$/g, '');
}

/** `startDate`, `start_date` and `start-date` all read as "Start date". */
export function templateLabel(key: string): string {
  const words = key
    .replace(/([\p{Ll}\p{N}])(\p{Lu})/gu, '$1 $2')
    .replace(/[_.-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!words) return key;
  const cased = words
    .split(' ')
    .map((word) => (/^\p{Lu}{2,}$/u.test(word) ? word : word.toLowerCase()))
    .join(' ');
  return cased.charAt(0).toUpperCase() + cased.slice(1);
}

function unquote(value: string): string {
  const text = value.trim();
  const first = text[0];
  return text.length >= 2 && (first === '"' || first === "'") && text.endsWith(first)
    ? text.slice(1, -1)
    : text;
}

/** Split on a separator, leaving quoted parts whole. */
function splitOutsideQuotes(source: string, separator: string): string[] {
  const parts: string[] = [];
  let quote = '';
  let current = '';
  let previous = '';
  for (const char of source) {
    if (quote) {
      if (char === quote) quote = '';
      current += char;
    } else if (char === '"' || (char === "'" && !/[\p{L}\p{N}]/u.test(previous))) {
      quote = char;
      current += char;
    } else if (char === separator) {
      parts.push(current);
      current = '';
    } else {
      current += char;
    }
    previous = char === separator && !quote ? '' : char;
  }
  parts.push(current);
  return parts;
}

function parseFilter(source: string): TemplateFilterCall | null {
  const [name = '', ...rest] = splitOutsideQuotes(source, ':');
  const id = name.trim().toLowerCase();
  if (!/^[a-z][\w]*$/.test(id)) return null;
  const args = rest.length > 0 ? splitOutsideQuotes(rest.join(':'), ',').map(unquote) : [];
  return { name: id, args };
}

function parseVariable(inner: string, raw: string): TemplateNode | null {
  const [name = '', ...filterParts] = splitOutsideQuotes(inner, '|');
  const key = templateKey(name);
  if (!key) return null;
  const filters: TemplateFilterCall[] = [];
  for (const part of filterParts) {
    const filter = parseFilter(part);
    if (!filter) return null;
    filters.push(filter);
  }
  const written = name.trim();
  const label = PLAIN_KEY.test(written) ? templateLabel(written) : capitalise(written);
  return { kind: 'variable', key, label, filters, raw };
}

function capitalise(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function parseCondition(source: string, negate: boolean): TemplateCondition | null {
  const text = source.trim();
  const match = COMPARISON.exec(text);
  if (match) {
    const operator = (match[1] ?? '').toLowerCase();
    const reversed = operator === '!=' || operator.includes('not');
    const key = templateKey(text.slice(0, match.index));
    const answer = text.slice(match.index + match[0].length);
    return key ? { key, negate: negate !== reversed, equals: unquote(answer) } : null;
  }
  const key = templateKey(source);
  return key ? { key, negate } : null;
}

type Token =
  | { readonly kind: 'text'; readonly text: string }
  | { readonly kind: 'node'; readonly node: TemplateNode }
  | { readonly kind: 'open'; readonly condition: TemplateCondition; readonly raw: string }
  | { readonly kind: 'else'; readonly raw: string }
  | { readonly kind: 'close'; readonly raw: string; readonly ownLine?: boolean };

function readTag(raw: string, inner: string, problems: TemplateProblem[]): Token {
  const body = inner.trim();
  const open = /^#\s*(if|unless)\s+(.+)$/i.exec(body);
  if (open) {
    const condition = parseCondition(open[2] ?? '', open[1]?.toLowerCase() === 'unless');
    if (condition) return { kind: 'open', condition, raw };
  } else if (/^else$/i.test(body)) {
    return { kind: 'else', raw };
  } else if (/^\/\s*(if|unless)$/i.test(body)) {
    return { kind: 'close', raw };
  } else if (!/^[#/]/.test(body)) {
    const node = parseVariable(inner, raw);
    if (node) return { kind: 'node', node };
  }
  problems.push({ code: 'bad-tag', message: `${raw} is not a tag this can read.`, tag: raw });
  return { kind: 'text', text: raw };
}

function tokenize(source: string, problems: TemplateProblem[]): Token[] {
  const tokens: Token[] = [];
  const pushText = (text: string) => {
    if (text) tokens.push({ kind: 'text', text });
  };
  let cursor = 0;
  for (const match of source.matchAll(TAG)) {
    let start = match.index;
    let end = start + match[0].length;
    if (match[0].startsWith('\\')) {
      pushText(source.slice(cursor, start) + match[0].slice(1));
      cursor = end;
      continue;
    }
    if (match[2] !== undefined) {
      const node = parseVariable(match[2], match[0]);
      pushText(source.slice(cursor, start));
      tokens.push(node ? { kind: 'node', node } : { kind: 'text', text: match[0] });
      cursor = end;
      continue;
    }
    const token = readTag(match[0], match[1] ?? '', problems);
    let ownLine = false;
    if (token.kind === 'open' || token.kind === 'else' || token.kind === 'close') {
      // A tag alone on its line takes the line with it, so no gap is left behind.
      const lineStart = source.lastIndexOf('\n', start - 1) + 1;
      const nextBreak = source.indexOf('\n', end);
      const lineEnd = nextBreak === -1 ? source.length : nextBreak;
      if (
        lineStart >= cursor &&
        !source.slice(lineStart, start).trim() &&
        !source.slice(end, lineEnd).trim()
      ) {
        start = lineStart;
        end = nextBreak === -1 ? source.length : nextBreak + 1;
        ownLine = true;
      }
    }
    pushText(source.slice(cursor, start));
    tokens.push(ownLine && token.kind === 'close' ? { ...token, ownLine } : token);
    cursor = end;
  }
  pushText(source.slice(cursor));
  return tokens;
}

interface Frame {
  readonly condition: TemplateCondition | null;
  readonly raw: string;
  readonly then: TemplateNode[];
  readonly otherwise: TemplateNode[];
  inElse: boolean;
}

export interface ParsedTemplate {
  readonly nodes: readonly TemplateNode[];
  readonly problems: readonly TemplateProblem[];
}

export function parseTemplate(source: string): ParsedTemplate {
  const problems: TemplateProblem[] = [];
  const root: Frame = { condition: null, raw: '', then: [], otherwise: [], inElse: false };
  const stack: Frame[] = [root];
  const top = () => stack[stack.length - 1] ?? root;
  const add = (node: TemplateNode) => {
    const frame = top();
    (frame.inElse ? frame.otherwise : frame.then).push(node);
  };
  const stray = (raw: string) => {
    problems.push({ code: 'stray-tag', message: `${raw} has no matching {{#if}}.`, tag: raw });
  };

  for (const token of tokenize(source, problems)) {
    if (token.kind === 'text') add(token);
    else if (token.kind === 'node') add(token.node);
    else if (token.kind === 'open') {
      stack.push({
        condition: token.condition,
        raw: token.raw,
        then: [],
        otherwise: [],
        inElse: false,
      });
    } else if (token.kind === 'else') {
      const frame = top();
      if (!frame.condition || frame.inElse) stray(token.raw);
      else frame.inElse = true;
    } else {
      const frame = top();
      if (!frame.condition) stray(token.raw);
      else {
        stack.pop();
        add({
          kind: 'if',
          condition: frame.condition,
          then: frame.then,
          otherwise: frame.otherwise,
          ...(token.ownLine && { ownLine: true }),
        });
      }
    }
  }

  while (stack.length > 1) {
    const frame = stack.pop();
    if (!frame?.condition) break;
    problems.push({
      code: 'unclosed-if',
      message: `${frame.raw} needs a closing {{/if}}.`,
      tag: frame.raw,
    });
    add({ kind: 'if', condition: frame.condition, then: frame.then, otherwise: frame.otherwise });
  }
  return { nodes: root.then, problems };
}
