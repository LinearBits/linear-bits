/**
 * Room step snippets are authored as one-line Go statement runs
 * (`a := 1; if x { continue }; b = 2`). Lay them out the way gofmt would:
 * one statement per line, block bodies indented, and spaces around
 * assignment, comparison and logical operators and after commas. Composite-
 * literal braces (`[]int{1, 2}`, written without a space before `{`),
 * anything inside parentheses, and for-clause semicolons stay inline.
 */
export function formatStepCode(code: string, indent = '\t'): string {
  return layoutGo(code, null)
    .lines.map((line) => indent.repeat(line.depth) + line.text)
    .join('\n');
}

/**
 * The Build steps of one room, laid out as the ONE program they are slices of.
 *
 * Authors split a solution across a room's steps, so a block opened in one
 * step (`for left < right {`) is closed in a later one. Formatted one step at
 * a time, that closing brace has nothing to match and lands as a stray `} }`
 * glued to the last statement. Formatted together, every brace finds its
 * block; each step then shows its own lines, dedented to its shallowest line,
 * so a step written inside a loop reads flush left and a step that closes the
 * loop shows that brace one level out. `null` (a prose cue) passes through.
 *
 * Only when some step closes a block it did not open: steps written as
 * standalone snippets keep their own layout, since composing them would nest a
 * later step's `return` inside a loop the author simply left implicit.
 */
export function composeStepCode(
  codes: readonly (string | null)[],
  indent = '\t',
): (string | null)[] {
  const sliced = codes.some((code) => code != null && layoutGo(code, null).stray > 0);
  if (!sliced) return codes.map((code) => (code == null ? null : formatStepCode(code, indent)));
  let program = '';
  const origins: number[] = [];
  codes.forEach((code, step) => {
    const text = code?.trim();
    if (!text) return;
    if (program) {
      program += '; ';
      origins.push(-1, -1);
    }
    program += text;
    for (let i = 0; i < text.length; i += 1) origins.push(step);
  });
  const laid = [...layoutGo(program, origins).lines];
  // A block the last step leaves open is closed where the program ends, on
  // that step: the composed solution is whole, not cut off mid-loop.
  const lastStep = origins.length ? origins[origins.length - 1]! : -1;
  for (let open = laid.at(-1)?.open ?? 0; open > 0 && lastStep >= 0; open -= 1) {
    laid.push({ depth: open - 1, text: '}', origin: lastStep, open: open - 1 });
  }
  const byStep = new Map<number, { depth: number; text: string }[]>();
  for (const line of laid) {
    const lines = byStep.get(line.origin) ?? [];
    lines.push(line);
    byStep.set(line.origin, lines);
  }
  return codes.map((code, step) => {
    if (code == null) return null;
    const lines = byStep.get(step);
    if (!lines?.length) return formatStepCode(code, indent) || null;
    const floor = Math.min(...lines.map((line) => line.depth));
    return lines.map((line) => indent.repeat(line.depth - floor) + line.text).join('\n');
  });
}

type LaidLine = Readonly<{
  depth: number;
  text: string;
  origin: number;
  /** Blocks still open after this line. */
  open: number;
}>;

function layoutGo(
  code: string,
  origins: readonly number[] | null,
): Readonly<{ lines: LaidLine[]; stray: number }> {
  const lines: LaidLine[] = [];
  const braces: boolean[] = [];
  /** Block-closing braces with no block open: a slice of a larger program. */
  let stray = 0;
  let line = '';
  let origin = -1;
  let depth = 0;
  let group = 0;
  let quote: string | null = null;

  const append = (text: string, at: number) => {
    if (!line.trim() && text.trim()) origin = origins?.[at] ?? 0;
    line += text;
  };
  const flush = () => {
    const text = line.trim();
    if (text) {
      lines.push({
        depth,
        text: spaceGoOperators(text),
        origin,
        open: braces.filter(Boolean).length,
      });
    }
    line = '';
    origin = -1;
  };

  for (let i = 0; i < code.length; i += 1) {
    const ch = code[i]!;
    if (quote) {
      append(ch, i);
      if (ch === '\\' && quote !== '`' && i + 1 < code.length) {
        i += 1;
        append(code[i]!, i);
      } else if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === '`') {
      quote = ch;
      append(ch, i);
    } else if (ch === '(' || ch === '[') {
      group += 1;
      append(ch, i);
    } else if (ch === ')' || ch === ']') {
      group = Math.max(0, group - 1);
      append(ch, i);
    } else if (ch === '{') {
      const block = group === 0 && code[i - 1] === ' ';
      braces.push(block);
      append(ch, i);
      if (block) {
        flush();
        depth += 1;
      } else {
        group += 1;
      }
    } else if (ch === '}') {
      if (!braces.length && group === 0) stray += 1;
      if (braces.pop()) {
        flush();
        depth = Math.max(0, depth - 1);
        append('}', i);
      } else {
        group = Math.max(0, group - 1);
        append(ch, i);
      }
    } else if (ch === ';' && group === 0 && !/^\s*for\s/.test(line)) {
      flush();
    } else {
      append(ch, i);
    }
  }
  flush();
  return { lines, stray };
}

/**
 * Operators gofmt always sets off with spaces, longest first so `:=` is never
 * read as `:` then `=`. Arithmetic is left as written: gofmt drops its spaces
 * when precedences mix (`a + b*c`), and guessing that wrong is worse than
 * leaving the author's spacing alone.
 */
const SPACED_OPERATORS = [
  '<<=',
  '>>=',
  '&^=',
  ':=',
  '==',
  '!=',
  '<=',
  '>=',
  '&&',
  '||',
  '+=',
  '-=',
  '*=',
  '/=',
  '%=',
  '|=',
  '&=',
  '^=',
  '<',
  '>',
  '=',
] as const;

/** Space a statement's binary operators and commas the way gofmt does; literals stay verbatim. */
export function spaceGoOperators(statement: string): string {
  let out = '';
  let quote: string | null = null;
  let i = 0;
  while (i < statement.length) {
    const ch = statement[i]!;
    if (quote) {
      out += ch;
      if (ch === '\\' && quote !== '`' && i + 1 < statement.length) {
        out += statement[i + 1];
        i += 2;
        continue;
      }
      if (ch === quote) quote = null;
      i += 1;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === '`') {
      quote = ch;
      out += ch;
      i += 1;
      continue;
    }
    // A comma, and a semicolon (only for-clauses keep one on a line), take one
    // space after and none before.
    if (ch === ',' || ch === ';') {
      const head = out.trimEnd();
      out = `${ch === ';' && /\bfor$/.test(head) ? `${head} ` : head}${ch} `;
      i += 1;
      while (statement[i] === ' ') i += 1;
      continue;
    }
    // Shifts, channel ops and `++`/`--` are not the operators above.
    const rest = statement.slice(i);
    if (/^(?:<<|>>|<-|\+\+|--)/.test(rest) && !/^(?:<<=|>>=)/.test(rest)) {
      out += rest.slice(0, 2);
      i += 2;
      continue;
    }
    const op = SPACED_OPERATORS.find((candidate) => rest.startsWith(candidate));
    if (op && out.trim()) {
      out = `${out.trimEnd()} ${op} `;
      i += op.length;
      while (statement[i] === ' ') i += 1;
      continue;
    }
    out += ch;
    i += 1;
  }
  return out.trimEnd();
}
