/**
 * The mechanical check every translated Build step must pass.
 *
 * Depth rooms author their Build steps in Go. A room's steps are shown in the
 * learner's solution language only when each translated snippet is a faithful
 * slice of THAT language's reference solution — never free-hand code. The
 * generator (scripts/generators/build-depth-room-language-steps.mts) runs this
 * before it emits a room, and the Build rung runs it again against the solution
 * text the learner actually loaded, so a drifted solution falls back to the Go
 * steps instead of showing lines the learner cannot find.
 *
 * A room passes when:
 *   - every snippet's lines, whitespace-normalised, appear in order in the
 *     reference solution;
 *   - no two snippets are the same, and together they never show a reference
 *     line more often than the reference has it (no step repeats another);
 *   - each snippet is well formed for its language. Java: a brace never closes
 *     a block the snippet did not open, indentation follows the blocks, every
 *     opened block has a body, and an `else`/`catch` follows its `if`/`try`.
 *     Python: indentation grows only under a `:` header, one level at a time,
 *     every header has a body, and `elif`/`else`/`except` follow their header.
 *     A snippet may END inside a block it opened, even on the header itself —
 *     the steps are slices of one program, as the Go steps are, and the next
 *     step carries the body — but it may never START inside one.
 */

export type StepLanguage = 'java' | 'python';

type StepIssueRule =
  | 'empty'
  | 'order'
  | 'duplicate'
  | 'brackets'
  | 'indent'
  | 'chain'
  | 'empty-block';

export type StepIssue = Readonly<{
  /** Index of the offending snippet; null for a room-level rule. */
  step: number | null;
  rule: StepIssueRule;
  detail: string;
}>;

const INDENT = 4;

/**
 * How the generated steps are split into lazily loaded shards. The generator
 * and the Build rung both place a room by this hash, so it is defined once.
 */
export const DEPTH_ROOM_STEP_SHARD_COUNT = 8;

export function depthRoomStepShard(roomId: string): number {
  // FNV-1a: stable across runtimes, and spreads the dated room ids evenly.
  let hash = 0x811c9dc5;
  for (let i = 0; i < roomId.length; i += 1) {
    hash ^= roomId.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash % DEPTH_ROOM_STEP_SHARD_COUNT;
}

/** A source line as the check compares it: trimmed, inner whitespace collapsed. */
function normalizeCodeLine(line: string): string {
  return line.trim().replace(/\s+/g, ' ');
}

function codeLines(text: string): string[] {
  return text.split('\n').filter((line) => line.trim() !== '');
}

/**
 * Where each line sits in the reference (0-based), matched in order and as
 * early as possible, or null when the lines are not an in-order subsequence.
 */
export function matchLinesInOrder(lines: readonly string[], reference: string): number[] | null {
  const source = reference.split('\n').map(normalizeCodeLine);
  const found: number[] = [];
  let at = 0;
  for (const line of lines) {
    const want = normalizeCodeLine(line);
    if (!want) continue;
    while (at < source.length && source[at] !== want) at += 1;
    if (at >= source.length) return null;
    found.push(at);
    at += 1;
  }
  return found;
}

/** Code with string/char literal contents blanked and any trailing comment cut. */
function stripLiterals(line: string, language: StepLanguage): string {
  let out = '';
  let quote: string | null = null;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i]!;
    if (quote) {
      if (ch === '\\') i += 1;
      else if (ch === quote) {
        quote = null;
        out += ch;
      }
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      out += ch;
      continue;
    }
    if (language === 'java' && ch === '/' && line[i + 1] === '/') break;
    if (language === 'python' && ch === '#') break;
    out += ch;
  }
  return out.trim();
}

/** Indentation level of a line, or null when it is not whole steps of spaces. */
function levelOf(line: string): number | null {
  const spaces = /^ */.exec(line)![0].length;
  if (line[spaces] === '\t' || spaces % INDENT !== 0) return null;
  return spaces / INDENT;
}

const OPEN: Readonly<Record<string, string>> = { ')': '(', ']': '[', '}': '{' };

type Frame = { ch: string; level: number; head: string };

function chainOf(head: string): 'if' | 'try' | null {
  const text = head.replace(/^[}\s]*/, '');
  if (/^(?:else\b|if\b)/.test(text)) return 'if';
  if (/^(?:try|catch|finally)\b/.test(text)) return 'try';
  return null;
}

/** A brace-less Java control header whose body is the next line. */
const JAVA_BARE_HEADER = /^(?:(?:else\s+)?if\s*\(.*\)|for\s*\(.*\)|while\s*\(.*\)|else|do)$/;
const JAVA_LABEL = /^(?:case\b.*|default)\s*:$/;

function checkJava(snippet: string, step: number, issues: StepIssue[]): void {
  const fail = (rule: StepIssueRule, detail: string) => void issues.push({ step, rule, detail });
  const stack: Frame[] = [];
  /** What the last statement at each level was, for `else`/`catch` to hang off. */
  const lastAt: ('if' | 'try' | null)[] = [];
  let bare: number | null = null;
  let opened = false;

  for (const [index, raw] of codeLines(snippet).entries()) {
    const where = `line ${index + 1}`;
    const level = levelOf(raw);
    if (level == null) return fail('indent', `${where} is not indented in steps of ${INDENT}`);
    const code = stripLiterals(raw, 'java');
    const top = stack.at(-1);
    const continuation = top?.ch === '(' || top?.ch === '[';
    if (!continuation) {
      const closers = /^}*/.exec(code)![0].length;
      if (opened && (closers || level <= (bare ?? stack.at(-1)?.level ?? -1)))
        return fail('empty-block', `${where} leaves the block above it empty`);
      // A `case` label's body ends where the indentation returns to the label.
      while (stack.at(-1)?.ch === ':' && (closers || level <= stack.at(-1)!.level)) stack.pop();
      let expected: number;
      let closedHead: string | null = null;
      if (closers) {
        const closed = stack.slice(-closers);
        if (closed.length < closers || closed.some((frame) => frame.ch !== '{'))
          return fail('brackets', `${where} closes a block the step never opened`);
        expected = closed[0]!.level;
        closedHead = closed[0]!.head;
      } else if (bare != null) {
        expected = bare + 1;
      } else {
        const inner = stack.findLast((frame) => frame.ch === '{' || frame.ch === ':');
        expected = inner ? inner.level + 1 : 0;
      }
      if (level !== expected)
        return fail('indent', `${where} is at level ${level}, not ${expected}`);
      bare = null;
      const rest = code.slice(closers).trim();
      const chain = /^(else|catch|finally)\b/.exec(rest)?.[1];
      if (chain) {
        const before = closers ? chainOf(closedHead ?? '') : (lastAt[level] ?? null);
        if (before !== (chain === 'else' ? 'if' : 'try'))
          return fail('chain', `${where} starts with ${chain} but follows no matching block`);
      }
      lastAt.length = level + 1;
      lastAt[level] = rest ? chainOf(rest) : chainOf(closedHead ?? '');
      if (JAVA_BARE_HEADER.test(rest)) bare = level;
    }
    const depth = stack.length;
    for (const ch of code) {
      if (ch === '(' || ch === '[' || ch === '{') stack.push({ ch, level, head: code });
      else if (ch === ')' || ch === ']' || ch === '}') {
        while (stack.at(-1)?.ch === ':') stack.pop();
        if (stack.at(-1)?.ch !== OPEN[ch])
          return fail('brackets', `${where} closes a bracket the step never opened`);
        stack.pop();
      }
    }
    if (!continuation && JAVA_LABEL.test(code)) stack.push({ ch: ':', level, head: code });
    opened =
      (stack.length > depth && stack.at(-1)!.ch !== '(' && stack.at(-1)!.ch !== '[') ||
      bare != null;
    if (stack.at(-1)?.ch === '{' && stack.length > depth && !/\{$/.test(code))
      return fail('brackets', `${where} opens a block mid-line`);
  }
  if (stack.some((frame) => frame.ch === '(' || frame.ch === '['))
    fail('brackets', 'a bracket is left open');
}

function pythonChain(code: string): 'if' | 'loop' | 'try' | null {
  if (/^(?:if|elif)\b/.test(code)) return 'if';
  if (/^(?:for|while)\b/.test(code)) return 'loop';
  if (/^(?:try|except)\b/.test(code)) return 'try';
  return null;
}

function checkPython(snippet: string, step: number, issues: StepIssue[]): void {
  const fail = (rule: StepIssueRule, detail: string) => void issues.push({ step, rule, detail });
  /** The statement that last started at each level, for `elif`/`else` to follow. */
  const chainAt: ('if' | 'loop' | 'try' | null)[] = [];
  let level = 0;
  let header = false;
  let group = 0;

  for (const [index, raw] of codeLines(snippet).entries()) {
    const where = `line ${index + 1}`;
    const code = stripLiterals(raw, 'python');
    if (group === 0) {
      const next = levelOf(raw);
      if (next == null) return fail('indent', `${where} is not indented in steps of ${INDENT}`);
      if (index === 0 && next !== 0) return fail('indent', 'the first line is indented');
      if (header && next !== level + 1)
        return fail('empty-block', `${where} leaves the block above it empty`);
      if (!header && next > level) return fail('indent', `${where} is indented with no header`);
      level = next;
      const chain = /^(elif|else|except|finally)\b/.exec(code)?.[1];
      if (chain) {
        const before = chainAt[level] ?? null;
        const ok =
          chain === 'elif' ? before === 'if' : chain === 'else' ? before != null : before === 'try';
        if (!ok)
          return fail('chain', `${where} starts with ${chain} but follows no matching block`);
      }
      chainAt.length = level + 1;
      chainAt[level] = chain === 'else' || chain === 'finally' ? null : pythonChain(code);
    }
    for (const ch of code) {
      if (ch === '(' || ch === '[' || ch === '{') group += 1;
      else if (ch === ')' || ch === ']' || ch === '}') group -= 1;
      if (group < 0) return fail('brackets', `${where} closes a bracket the step never opened`);
    }
    header = group === 0 && /:$/.test(code);
  }
  if (group !== 0) fail('brackets', 'a bracket is left open');
}

/**
 * Every issue with a room's translated steps, in step order. An empty list is
 * the only passing result.
 */
export function checkLanguageSteps(
  snippets: readonly string[],
  reference: string,
  language: StepLanguage,
): StepIssue[] {
  const issues: StepIssue[] = [];
  const available = new Map<string, number>();
  for (const line of reference.split('\n')) {
    const key = normalizeCodeLine(line);
    if (key) available.set(key, (available.get(key) ?? 0) + 1);
  }
  const used = new Map<string, number>();
  const seen = new Map<string, number>();
  snippets.forEach((snippet, step) => {
    const lines = codeLines(snippet);
    if (!lines.length) {
      issues.push({ step, rule: 'empty', detail: 'the step has no code' });
      return;
    }
    const key = lines.map(normalizeCodeLine).join('\n');
    const twin = seen.get(key);
    if (twin != null) {
      issues.push({ step, rule: 'duplicate', detail: `the step repeats step ${twin + 1}` });
    } else seen.set(key, step);
    if (!matchLinesInOrder(lines, reference)) {
      issues.push({ step, rule: 'order', detail: 'its lines are not in the reference, in order' });
    }
    for (const line of lines) {
      const norm = normalizeCodeLine(line);
      used.set(norm, (used.get(norm) ?? 0) + 1);
    }
    if (language === 'java') checkJava(snippet, step, issues);
    else checkPython(snippet, step, issues);
  });
  for (const [line, times] of used) {
    const has = available.get(line) ?? 0;
    // A line the reference lacks altogether is already an `order` issue.
    if (has && times > has) {
      issues.push({
        step: null,
        rule: 'duplicate',
        detail: `"${line}" is shown ${times} times but the reference has it ${has}`,
      });
    }
  }
  return issues;
}
