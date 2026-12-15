import { defaultIndentFor, languageInfo } from './ideaCodeSyntax';

// ---------------------------------------------------------------------------
// Text helpers (pure; unit tested)
// ---------------------------------------------------------------------------

export function countLines(code: string): number {
  if (!code) return 0;
  let lines = 1;
  for (let at = code.indexOf('\n'); at !== -1; at = code.indexOf('\n', at + 1)) lines += 1;
  return lines;
}

export function firstLines(code: string, max: number): string {
  let at = -1;
  for (let line = 0; line < max; line++) {
    at = code.indexOf('\n', at + 1);
    if (at === -1) return code;
  }
  return code.slice(0, at);
}

/**
 * The indent the code already uses (tabs, 2 or 4 spaces…), else the card's
 * tab size, else the language default.
 */
export function indentUnit(code: string, language: string, tab: number | null = null): string {
  if (/^\t/m.test(code)) return '\t';
  if (tab) return ' '.repeat(tab);
  let min = 0;
  for (const match of code.matchAll(/^( +)\S/gm)) {
    const width = match[1]?.length ?? 0;
    if (width >= 2 && (!min || width < min)) min = width;
  }
  return min >= 2 && min <= 8 ? ' '.repeat(min) : defaultIndentFor(language);
}

/**
 * Trailing whitespace, tab indents, stray NBSP / zero-width chars and runs of
 * blank lines. Tabs become `tab` spaces (else the language's indent); a
 * tab-indented language (Go) keeps its tabs.
 */
export function tidyCode(code: string, language: string, tab: number | null = null): string {
  const unit = defaultIndentFor(language);
  const spaces = unit === '\t' ? null : tab ? ' '.repeat(tab) : unit;
  return code
    .replace(/\r\n?/g, '\n')
    .replace(/\u00a0/g, ' ')
    .replace(/\u200b|\u200c|\u200d|\ufeff/g, '')
    .split('\n')
    .map((raw) => {
      const line = raw.replace(/[ \t]+$/, '');
      if (!spaces) return line;
      const lead = /^[ \t]*/.exec(line)?.[0] ?? '';
      return lead.includes('\t') ? lead.replace(/\t/g, spaces) + line.slice(lead.length) : line;
    })
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/^\n+|\n+$/g, '');
}

export interface CodeEditState {
  value: string;
  start: number;
  end: number;
}

/** Replace `from..to` with `insert`, then select `selStart..selEnd`. */
export interface CodeEdit {
  from: number;
  to: number;
  insert: string;
  selStart: number;
  selEnd: number;
}

function lineStartOf(value: string, at: number): number {
  return at <= 0 ? 0 : value.lastIndexOf('\n', at - 1) + 1;
}

/** Whole lines touched by a selection (one ending right after a newline stops there). */
function lineBounds(value: string, start: number, end: number): [number, number] {
  const last = end > start && value.charAt(end - 1) === '\n' ? end - 1 : end;
  const stop = value.indexOf('\n', last);
  return [lineStartOf(value, start), stop === -1 ? value.length : stop];
}

/** Tab / Shift+Tab: insert one indent, or (multi-line / outdent) shift whole lines. */
export function indentEdit(state: CodeEditState, unit: string, outdent: boolean): CodeEdit {
  const { value, start, end } = state;
  const multi = value.slice(start, end).includes('\n');
  if (!outdent && !multi)
    return {
      from: start,
      to: end,
      insert: unit,
      selStart: start + unit.length,
      selEnd: start + unit.length,
    };
  const [from, to] = lineBounds(value, start, end);
  const width = unit === '\t' ? 4 : unit.length;
  let firstShift = 0;
  const insert = value
    .slice(from, to)
    .split('\n')
    .map((line, index) => {
      let next: string;
      if (outdent) {
        const remove = line.startsWith('\t')
          ? 1
          : Math.min(width, /^ */.exec(line)?.[0].length ?? 0);
        next = line.slice(remove);
      } else {
        next = line.trim() ? unit + line : line;
      }
      if (index === 0) firstShift = next.length - line.length;
      return next;
    })
    .join('\n');
  if (multi) return { from, to, insert, selStart: from, selEnd: from + insert.length };
  const selStart = Math.max(from, start + firstShift);
  return { from, to, insert, selStart, selEnd: Math.max(selStart, end + firstShift) };
}

const CLOSERS: Record<string, string> = { '{': '}', '[': ']', '(': ')' };

/** Enter: keep the line's indent, add one after an opener, split `{|}` onto three lines. */
export function newlineEdit(state: CodeEditState, unit: string, language: string): CodeEdit {
  const { value, start, end } = state;
  const before = value.slice(lineStartOf(value, start), start);
  const indent = /^[ \t]*/.exec(before)?.[0] ?? '';
  const last = before.trimEnd().slice(-1);
  const closer = CLOSERS[last];
  const opens = closer !== undefined || (last === ':' && languageInfo(language).id === 'python');
  if (closer !== undefined && value.charAt(end) === closer) {
    const caret = start + 1 + indent.length + unit.length;
    return {
      from: start,
      to: end,
      insert: `\n${indent}${unit}\n${indent}`,
      selStart: caret,
      selEnd: caret,
    };
  }
  const insert = `\n${indent}${opens ? unit : ''}`;
  return {
    from: start,
    to: end,
    insert,
    selStart: start + insert.length,
    selEnd: start + insert.length,
  };
}

const OPEN_PAIRS: Record<string, string> = {
  '{': '}',
  '[': ']',
  '(': ')',
  '"': '"',
  "'": "'",
  '`': '`',
};
const CLOSE_CHARS = new Set([')', ']', '}', '"', "'", '`']);

/**
 * Typing an opener or quote: wrap a selection in the pair, or close it when the
 * caret sits before whitespace / a closer (so `foo|bar` stays a plain insert);
 * typing the closer that already follows the caret steps over it; `}` on an
 * otherwise blank line drops one indent first.
 */
export function pairEdit(state: CodeEditState, key: string, unit: string): CodeEdit | null {
  const { value, start, end } = state;
  const next = value.charAt(end);
  const quote = key === '"' || key === "'" || key === '`';
  if (start === end && CLOSE_CHARS.has(key) && next === key)
    return { from: start, to: end, insert: '', selStart: start + 1, selEnd: start + 1 };
  if (key === '}' && start === end) {
    const lineStart = lineStartOf(value, start);
    const before = value.slice(lineStart, start);
    const lineEnd = value.indexOf('\n', start);
    const after = value.slice(start, lineEnd === -1 ? value.length : lineEnd);
    if (before && !/[^ \t]/.test(before) && !after.trim()) {
      const width = unit === '\t' ? 1 : unit.length;
      const trimmed = before.endsWith('\t')
        ? before.slice(0, -1)
        : before.slice(0, Math.max(0, before.length - width));
      const caret = lineStart + trimmed.length + 1;
      return { from: lineStart, to: start, insert: `${trimmed}}`, selStart: caret, selEnd: caret };
    }
  }
  const closer = OPEN_PAIRS[key];
  if (closer === undefined) return null;
  if (start !== end) {
    const inner = value.slice(start, end);
    return {
      from: start,
      to: end,
      insert: `${key}${inner}${closer}`,
      selStart: start + 1,
      selEnd: start + 1 + inner.length,
    };
  }
  if (next && !/[\s)\]};,:]/.test(next)) return null;
  // A quote right after a word character is an apostrophe or a closing quote.
  if (quote && /[\w]/.test(value.charAt(start - 1))) return null;
  return {
    from: start,
    to: end,
    insert: `${key}${closer}`,
    selStart: start + 1,
    selEnd: start + 1,
  };
}

/** Backspace inside space indentation removes back to the previous indent stop. */
export function backspaceEdit(state: CodeEditState, unit: string): CodeEdit | null {
  const { value, start, end } = state;
  if (start !== end || start === 0) return null;
  // Backspace between an empty pair the editor closed removes both halves.
  const opener = value.charAt(start - 1);
  if (OPEN_PAIRS[opener] !== undefined && value.charAt(start) === OPEN_PAIRS[opener])
    return { from: start - 1, to: start + 1, insert: '', selStart: start - 1, selEnd: start - 1 };
  if (unit === '\t') return null;
  const before = value.slice(lineStartOf(value, start), start);
  if (!before || /[^ ]/.test(before)) return null;
  const remove = ((before.length - 1) % unit.length) + 1;
  if (remove <= 1) return null;
  return {
    from: start - remove,
    to: start,
    insert: '',
    selStart: start - remove,
    selEnd: start - remove,
  };
}

/** ⌘/ — toggle the language's line comment on every touched line. */
export function commentEdit(state: CodeEditState, token: string | null): CodeEdit | null {
  const { value, start, end } = state;
  if (!token) return null;
  const [from, to] = lineBounds(value, start, end);
  const lines = value.slice(from, to).split('\n');
  const filled = lines.filter((line) => line.trim());
  if (!filled.length) return null;
  const commented = filled.every((line) => line.trimStart().startsWith(token));
  const pad = Math.min(...filled.map((line) => /^[ \t]*/.exec(line)?.[0].length ?? 0));
  const insert = lines
    .map((line) => {
      if (!line.trim()) return line;
      if (!commented) return `${line.slice(0, pad)}${token} ${line.slice(pad)}`;
      const at = line.indexOf(token);
      const rest = line.slice(at + token.length);
      return line.slice(0, at) + (rest.startsWith(' ') ? rest.slice(1) : rest);
    })
    .join('\n');
  if (lines.length > 1 || start !== end)
    return { from, to, insert, selStart: from, selEnd: from + insert.length };
  const caret = Math.max(from, start + insert.length - (to - from));
  return { from, to, insert, selStart: caret, selEnd: caret };
}
