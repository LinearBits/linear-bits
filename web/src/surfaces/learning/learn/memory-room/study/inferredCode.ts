/**
 * From a cue's inferred code to the lines of a real solution that mention it.
 *
 * The legacy lexicon states what each beacon and prop infers as Python-flavoured
 * pseudocode with the identifiers in backticks — `memo[state]`, `slow = slow.next`,
 * `heappush`. Newer Go rooms carry literal snippets. A learner wants to know
 * where that shape lives in their solution. Without per-problem annotations,
 * the available answer is lexical: lines that mention those identifiers.
 *
 * So this is deliberately a find, not an understanding. It is labelled as
 * "lines mentioning …" in the UI. A short pointer (`lo`, `l`) never lights a
 * line by itself; a function call does, including a one-letter name and the
 * Java or Go spelling of that call. When the cue has no real identifier it
 * says nothing rather than forcing a hit. Two small tables make it useful
 * across the three shipped languages: snake/camel case is folded before
 * comparing, and the few Python idioms with fixed Java/Go spellings are
 * mapped by hand.
 */

import { hasOwn } from '@/lib/runtime/hasOwn';

/** Identifier-ish runs, including dotted member chains (`curr.next`). */
const IDENT = /[A-Za-z_][A-Za-z0-9_]*(?:\.[A-Za-z_][A-Za-z0-9_]*)*/g;
const BACKTICK = /`([^`]+)`/g;

/**
 * Words that appear in almost every infers line and almost every solution,
 * or that the lexicon uses as placeholders rather than identifiers.
 */
const STOP = new Set([
  'if',
  'else',
  'elif',
  'for',
  'while',
  'in',
  'not',
  'and',
  'or',
  'is',
  'return',
  'continue',
  'break',
  'def',
  'class',
  'none',
  'true',
  'false',
  'len',
  'range',
  'max',
  'min',
  'int',
  'str',
  'list',
  'self',
  'new',
  'var',
  'val',
  'let',
  'const',
  'func',
  'public',
  'private',
  'static',
  'void',
  // Placeholders the lexicon writes in code font.
  'run',
  'cond',
  'ok',
  'valid',
  'choice',
  'state',
  'payload',
  'key',
  'x',
  'k',
  'v',
  'n',
  'i',
  'j',
  'a',
  'b',
  'c',
  'd',
  'f',
  'q',
  's',
  'u',
  'w',
  'nb',
  'neighbours',
  'combine',
  'left',
  'right',
  'node',
  'start',
  'best',
  'res',
  'out',
  'inn',
  'cap',
  'cnt',
  'val',
  'tmp',
]);

/** Single-letter identifiers the grammar genuinely uses as pointer names. */
const SHORT_KEEP = new Set(['l', 'r']);

/**
 * Pointer names that must not light a line alone. A short function call is
 * not in this set: `f(n)` is the whole cue, and the line that calls it is
 * the match.
 */
const WEAK_ALONE = new Set(['l', 'r', 'lo', 'hi']);

/**
 * Python spellings with a fixed equivalent in Java / Go. Each entry lists the
 * identifiers that count as the same token on a solution line. Comparison is
 * on the folded form (see {@link fold}), so `heappush` ≈ `heapPush`.
 */
const SYNONYMS: Readonly<Record<string, readonly string[]>> = {
  heappush: ['offer', 'push', 'add'],
  heappop: ['poll', 'pop', 'remove'],
  heapify: ['priorityqueue', 'heap'],
  popleft: ['pollfirst', 'removefirst', 'poll', 'remove', 'shift'],
  appendleft: ['offerfirst', 'addfirst', 'unshift'],
  append: ['add', 'push', 'offer'],
  deque: ['arraydeque', 'linkedlist', 'queue'],
  memo: ['memo', 'cache', 'dp'],
  dp: ['dp', 'memo', 'table'],
  seen: ['seen', 'visited', 'vis'],
  prev: ['prev', 'previous', 'last'],
  curr: ['curr', 'cur', 'current', 'node'],
  nxt: ['nxt', 'next'],
  lo: ['lo', 'low', 'left', 'l'],
  hi: ['hi', 'high', 'right', 'r'],
  mid: ['mid', 'middle'],
  l: ['l', 'lo', 'low', 'left'],
  r: ['r', 'hi', 'high', 'right'],
  slow: ['slow', 'tortoise'],
  fast: ['fast', 'hare'],
  stack: ['stack', 'stk', 'st'],
  heap: ['heap', 'pq', 'priorityqueue', 'minheap', 'maxheap'],
  find: ['find', 'root', 'parent'],
  union: ['union', 'unite', 'merge'],
  dummy: ['dummy', 'sentinel', 'head'],
  isend: ['isend', 'isword', 'end', 'terminal', 'isterminal'],
  children: ['children', 'child', 'next', 'kids'],
  prefix: ['prefix', 'pre', 'prefixsum', 'pre'],
  suffix: ['suffix', 'suf', 'suffixprod'],
  sort: ['arrayssort', 'collectionssort', 'sortslice', 'sortints', 'sort', 'sorted', 'sortby'],
  ord: ['ord', 'charat', 'chars'],
  isalnum: ['isalnum', 'isletterordigit', 'isalphanumeric', 'unicode'],
  split: ['split', 'fields', 'tokens'],
  randrange: ['randrange', 'random', 'nextint', 'intn', 'rand'],
  bound: ['bound', 'limit', 'prune'],
  path: ['path', 'current', 'combo', 'subset'],
  queue: ['queue', 'q', 'deque'],
  intervals: ['intervals', 'interval', 'ranges', 'meetings'],
  buckets: ['buckets', 'bucket', 'bins'],
  evict: ['evict', 'removeeldest', 'removelast', 'remove'],
  put: ['put', 'set', 'insert'],
  get: ['get', 'lookup', 'fetch'],
  pop: ['pop', 'poll', 'remove'],
  peek: ['peek', 'top', 'front'],
  match: ['match', 'matches', 'pair', 'pairs'],
};

/** Fold an identifier so `is_end`, `isEnd` and `IsEnd` compare equal. */
export function fold(identifier: string): string {
  return identifier.replace(/_/g, '').toLowerCase();
}

function splitDotted(token: string): string[] {
  return token.split('.').filter(Boolean);
}

/** `f(n)` and `f (n)` are calls; `f = 1` and `if (` are not. */
function usedAsCall(source: string, at: number, name: string): boolean {
  return /^\s*\(/.test(source.slice(at + name.length));
}

function calledOnLine(bare: string, spelled: string): boolean {
  let from = 0;
  while (from < bare.length) {
    const at = bare.indexOf(spelled, from);
    if (at < 0) return false;
    const before = at === 0 ? '' : bare[at - 1]!;
    if (!/[A-Za-z0-9_]/.test(before) && usedAsCall(bare, at, spelled)) return true;
    from = at + 1;
  }
  return false;
}

/**
 * The identifiers a cue's inferred code is asking the solution for.
 *
 * Backticked fragments count for legacy prose cues. Authored Go cues are code
 * throughout, so their full snippet counts. Other prose still yields no tokens.
 */
const cueTokensCache = new Map<string, readonly string[]>();

export function cueTokens(
  code: string | undefined | null,
  codeLanguage?: string,
): readonly string[] {
  if (!code) return [];
  const cacheKey = `${codeLanguage ?? ''}\0${code}`;
  const cached = cueTokensCache.get(cacheKey);
  if (cached) return cached;
  const fragments = [...code.matchAll(BACKTICK)].map((match) => match[1] ?? '');
  if (!fragments.length && codeLanguage === 'go') fragments.push(code);
  const tokens = new Set<string>();
  for (const fragment of fragments) {
    for (const match of fragment.matchAll(IDENT)) {
      const whole = match[0];
      let offset = match.index ?? 0;
      for (const part of splitDotted(whole)) {
        const at = fragment.indexOf(part, offset);
        const lower = part.toLowerCase();
        const call = at >= 0 && usedAsCall(fragment, at, part);
        offset = (at >= 0 ? at : offset) + part.length;
        // `f` is on the stoplist as a placeholder, but `f(n)` is the whole
        // cue for a one-letter function. Longer stop words (`max`, `range`)
        // stay dropped even when they are called.
        if (STOP.has(lower) && !(lower.length === 1 && call)) continue;
        if (lower.length === 1 && !SHORT_KEEP.has(lower) && !call) continue;
        tokens.add(part);
      }
    }
  }
  const result = [...tokens];
  cueTokensCache.set(cacheKey, result);
  return result;
}

/** Folded spellings that count as a hit for one cue token. */
function acceptedForms(token: string): ReadonlySet<string> {
  const folded = fold(token);
  const forms = new Set<string>();
  const synonyms = hasOwn(SYNONYMS, folded) ? SYNONYMS[folded] : undefined;
  for (const synonym of synonyms ?? []) forms.add(fold(synonym));
  forms.add(folded);
  return forms;
}

export type CueLineMatch = Readonly<{
  /** 0-based line indexes, ascending. */
  lines: readonly number[];
  /**
   * The SOLUTION's own identifiers that answered the cue, as spelled in the
   * code (`low, high` for a cue that asked for `l, r`), in first-seen order.
   */
  matched: readonly string[];
}>;

const EMPTY_MATCH: CueLineMatch = { lines: [], matched: [] };

/**
 * Lines of `source` that mention the cue's identifiers.
 *
 * A line counts when it carries a "strong" token (three characters or more,
 * folded), a short function call (a one-letter `f(n)`, in Python or in the
 * Java and Go spelling of that call), or at least two of the cue's tokens.
 * Pointer names like `lo` / `hi` still need company, which is what keeps a
 * loop variable from lighting a whole function.
 */
export function matchCueLines(
  source: string | undefined | null,
  tokens: readonly string[],
): CueLineMatch {
  if (!source || !tokens.length) return EMPTY_MATCH;
  const accepted = tokens.map((token) => ({ token, forms: acceptedForms(token) }));
  const lines: number[] = [];
  const matched: string[] = [];
  const seenMatched = new Set<string>();

  source.split('\n').forEach((line, index) => {
    // Strip string literals and comments: an identifier inside a quoted
    // example or a trailing comment is not the solution using it.
    const bare = line
      .replace(/"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|`[^`]*`/g, '""')
      .replace(/\/\/.*$|#.*$/g, '');
    // Folded form → the spelling the solution actually uses.
    const present = new Map<string, string>();
    for (const match of bare.matchAll(IDENT)) {
      const whole = match[0];
      if (whole.includes('.')) {
        const wholeFolded = fold(whole.replace(/\./g, ''));
        if (!present.has(wholeFolded)) present.set(wholeFolded, whole);
      }
      for (const part of splitDotted(whole)) {
        const folded = fold(part);
        if (!present.has(folded)) present.set(folded, part);
      }
    }
    if (!present.size) return;

    const hits: Array<{ token: string; spelled: string }> = [];
    for (const { token, forms } of accepted) {
      let foundForm: string | undefined;
      for (const candidate of forms) {
        if (present.has(candidate)) {
          foundForm = candidate;
          break;
        }
      }
      if (foundForm) {
        hits.push({ token, spelled: present.get(foundForm)! });
      }
    }
    const strong =
      hits.some(({ token }) => fold(token).length >= 3) ||
      hits.some(
        ({ token, spelled }) =>
          fold(token).length < 3 && !WEAK_ALONE.has(fold(token)) && calledOnLine(bare, spelled),
      );
    if (!hits.length || (!strong && hits.length < 2)) return;
    lines.push(index);
    for (const { spelled } of hits) {
      const key = fold(spelled);
      if (seenMatched.has(key)) continue;
      seenMatched.add(key);
      matched.push(spelled);
    }
  });

  if (!lines.length) return EMPTY_MATCH;
  return { lines, matched };
}

/**
 * The code a cue infers, as one readable block.
 *
 * Infers lines are written as prose with code fragments; for the popover the
 * fragments are what matter, so they are pulled to the front — each on its own
 * line — and the prose keeps the explanation below. A line with no fragments
 * (a climb bucket, a trap) is shown as it is.
 */
export function cueCodeBlock(code: string | undefined | null): Readonly<{
  fragments: readonly string[];
  prose: string;
}> {
  if (!code) return { fragments: [], prose: '' };
  const fragments = [...code.matchAll(BACKTICK)].map((match) => (match[1] ?? '').trim());
  const prose = code
    .replace(BACKTICK, (_whole, inner: string) => inner)
    .replace(/\s+/g, ' ')
    .trim();
  return { fragments: [...new Set(fragments.filter(Boolean))], prose };
}

export function cueCodeDisplay(
  code: string | undefined | null,
  authoredLanguage: string | undefined,
  variant: Readonly<{ lang?: string | null; text: string }> | undefined,
  match: CueLineMatch,
): Readonly<{ label: string; fragments: readonly string[]; prose: string }> | null {
  if (!code) return null;
  const block = cueCodeBlock(code);
  const authored = authoredLanguage?.toLowerCase();
  const selected = variant?.lang?.toLowerCase();
  const languageName = (language: string) =>
    language === 'go'
      ? 'Go'
      : language === 'python'
        ? 'Python'
        : language === 'java'
          ? 'Java'
          : language;

  if (!block.fragments.length && authored !== 'go') {
    return { label: 'Infers', fragments: [], prose: block.prose };
  }

  if (authored && selected && authored !== selected && variant) {
    const sourceLines = variant.text.split('\n');
    const matchedNames = new Set(match.matched.map(fold));
    const selectedLines = match.lines
      .map((line) => {
        const source = sourceLines[line] ?? '';
        const names = new Set(
          [...source.matchAll(IDENT)].flatMap((token) => splitDotted(token[0])).map(fold),
        );
        const writesState = /(?:^|[^!<>=])=(?!=)/.test(source);
        return {
          line,
          score:
            [...names].filter((name) => matchedNames.has(name)).length * 2 + Number(writesState),
        };
      })
      .sort((a, b) => b.score - a.score || a.line - b.line)
      .slice(0, 3)
      .sort((a, b) => a.line - b.line);
    const excerpts = selectedLines
      .map((line) => {
        const source = sourceLines[line.line]?.trim();
        return source ? `${line.line + 1}: ${source}` : null;
      })
      .filter((line): line is string => Boolean(line));
    return {
      label: `${languageName(selected)} solution lines`,
      fragments: excerpts,
      prose: excerpts.length
        ? match.lines.length > excerpts.length
          ? `${excerpts.length} of ${match.lines.length} matching lines shown.`
          : ''
        : `No direct ${languageName(selected)} line match for this cue.`,
    };
  }

  return {
    label:
      authored === 'python'
        ? 'Python-style cue'
        : authored
          ? `${languageName(authored)} code cue`
          : 'Infers',
    fragments: authored === 'go' && !block.fragments.length ? [code] : block.fragments,
    prose: authored === 'go' ? '' : block.prose,
  };
}
