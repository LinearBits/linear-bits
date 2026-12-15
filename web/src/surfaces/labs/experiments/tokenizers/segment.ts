/**
 * Every segmentation algorithm the lab demonstrates, plus the toy vocabularies
 * the subword tokenizers train on.
 *
 * Pure functions over `(input, params)` with no React and no DOM: the canvas
 * calls `simulateTokenizer` and renders whatever spans come back, so a
 * tokenizer's behaviour can be reasoned about — and tested — without mounting
 * React Flow. Display concerns (escaping invisible characters, the sample
 * library) deliberately live with the nodes instead, so nothing here has to
 * know how a token is drawn.
 */
import { leadingChars } from '@/lib/utils/codePoints';
import type { Simulation, Token, TokenizerId, TokenizerParams } from './tokenizers';

function fromRegex(input: string, expression: RegExp, type: string): Token[] {
  return Array.from(input.matchAll(expression), (match) => {
    const start = match.index ?? 0;
    return { text: match[0], start, end: start + match[0].length, type };
  });
}

const MAX_CUSTOM_PATTERN_LENGTH = 200;
const MAX_CUSTOM_PATTERN_INPUT_LENGTH = 4_000;
const MAX_CUSTOM_PATTERN_STEPS = 2_000;
const MAX_CUSTOM_PATTERN_DEPTH = 8;
const MAX_CUSTOM_PATTERN_REPEAT = 50;

/**
 * Static safety check for user-entered delimiter regexes to block catastrophic
 * backtracking (ReDoS): overly long patterns, backreferences, excessive bounded
 * repeats, nested quantifiers (`(a+)+`, `(.+)*`), and quantified alternations
 * (`(a|aa)+`).
 */
function validateSafeRegexPattern(pattern: string): string | null {
  if (pattern.length > MAX_CUSTOM_PATTERN_LENGTH) {
    return `The delimiter expression is too long (max ${MAX_CUSTOM_PATTERN_LENGTH} characters).`;
  }

  interface GroupFrame {
    hasRepeat: boolean;
    hasAlternation: boolean;
    hasLookaround: boolean;
  }

  const stack: GroupFrame[] = [{ hasRepeat: false, hasAlternation: false, hasLookaround: false }];
  let inCharClass = false;
  let lastClosedGroup: GroupFrame | null = null;

  const parseBraceQuantifier = (
    start: number,
  ): { end: number; repeatsMoreThanOnce: boolean; tooLarge: boolean } | null => {
    const match = /^\{(\d+)(?:,(\d*))?\}/.exec(pattern.slice(start));
    if (!match) return null;
    const min = Number(match[1]);
    const hasComma = match[0].includes(',');
    const max = hasComma ? (match[2] === '' ? Infinity : Number(match[2])) : min;
    const tooLarge =
      min > MAX_CUSTOM_PATTERN_REPEAT || (Number.isFinite(max) && max > MAX_CUSTOM_PATTERN_REPEAT);
    return {
      end: start + match[0].length - 1,
      repeatsMoreThanOnce: max > 1,
      tooLarge,
    };
  };

  for (let i = 0; i < pattern.length; i += 1) {
    const ch = pattern[i]!;
    if (ch === '\\') {
      const next = pattern[i + 1];
      if (!inCharClass && next !== undefined) {
        if ((next >= '1' && next <= '9') || next === 'k') {
          return 'Backreferences are not allowed in custom delimiter expressions.';
        }
      }
      lastClosedGroup = null;
      i += 1;
      continue;
    }

    if (inCharClass) {
      if (ch === ']') inCharClass = false;
      continue;
    }

    if (ch === '[') {
      inCharClass = true;
      lastClosedGroup = null;
      continue;
    }

    if (ch === '(') {
      if (stack.length > MAX_CUSTOM_PATTERN_DEPTH) {
        return 'The delimiter expression nests too many groups.';
      }
      const isLookaround =
        pattern.startsWith('(?=', i) ||
        pattern.startsWith('(?!', i) ||
        pattern.startsWith('(?<=', i) ||
        pattern.startsWith('(?<!', i);
      if (isLookaround) {
        stack[stack.length - 1]!.hasLookaround = true;
      }
      stack.push({ hasRepeat: false, hasAlternation: false, hasLookaround: isLookaround });
      lastClosedGroup = null;
      continue;
    }

    if (ch === ')') {
      if (stack.length > 1) {
        const closed = stack.pop()!;
        const parent = stack[stack.length - 1]!;
        if (closed.hasRepeat) parent.hasRepeat = true;
        if (closed.hasLookaround) parent.hasLookaround = true;
        lastClosedGroup = closed;
      } else {
        lastClosedGroup = null;
      }
      continue;
    }

    if (ch === '|') {
      stack[stack.length - 1]!.hasAlternation = true;
      lastClosedGroup = null;
      continue;
    }

    if (ch === '*' || ch === '+' || ch === '{') {
      let repeatsMoreThanOnce = true;
      if (ch === '{') {
        const parsed = parseBraceQuantifier(i);
        if (!parsed) {
          lastClosedGroup = null;
          continue;
        }
        if (parsed.tooLarge) {
          return `Repetition counts above ${MAX_CUSTOM_PATTERN_REPEAT} are not allowed.`;
        }
        repeatsMoreThanOnce = parsed.repeatsMoreThanOnce;
        i = parsed.end;
      }
      if (pattern[i + 1] === '?') i += 1;
      if (repeatsMoreThanOnce) {
        if (
          lastClosedGroup &&
          (lastClosedGroup.hasRepeat ||
            lastClosedGroup.hasAlternation ||
            lastClosedGroup.hasLookaround)
        ) {
          return 'This expression can cause catastrophic backtracking; simplify nested or alternating quantifiers.';
        }
        stack[stack.length - 1]!.hasRepeat = true;
      }
      lastClosedGroup = null;
      continue;
    }

    if (ch === '?') {
      lastClosedGroup = null;
      continue;
    }

    lastClosedGroup = null;
  }

  return null;
}

/**
 * Split on the delimiter's own matches rather than `String#split`, which also
 * returns every capture group — a pattern like `\s*(,)\s*` turned each comma
 * into a token.
 */
function splitTokens(
  input: string,
  expression: RegExp,
  type: string,
  maxSteps?: number,
): { tokens: Token[]; exceededSteps?: boolean } {
  const global = expression.flags.includes('g')
    ? expression
    : new RegExp(expression.source, `${expression.flags}g`);
  const tokens: Token[] = [];
  const push = (start: number, end: number) => {
    if (end > start) tokens.push({ text: input.slice(start, end), start, end, type });
  };
  let cursor = 0;
  let steps = 0;
  for (const match of input.matchAll(global)) {
    steps += 1;
    if (maxSteps !== undefined && steps > maxSteps) {
      return { tokens: [], exceededSteps: true };
    }
    const at = match.index ?? 0;
    if (match[0].length === 0 && (at === 0 || at >= input.length)) continue;
    push(cursor, at);
    cursor = at + match[0].length;
  }
  push(cursor, input.length);
  return { tokens };
}

function ngrams(input: string, min: number, max: number, edgeOnly: boolean): Token[] {
  const tokens: Token[] = [];
  const safeMin = Math.max(1, Math.min(min, max));
  const safeMax = Math.max(safeMin, max);
  for (let size = safeMin; size <= safeMax; size += 1) {
    const finalStart = edgeOnly ? 0 : Math.max(0, input.length - size);
    for (let start = 0; start <= finalStart; start += 1) {
      const text = input.slice(start, start + size);
      if (text.length !== size) continue;
      tokens.push({ text, start, end: start + size, type: edgeOnly ? 'PREFIX' : `${size}-GRAM` });
      if (edgeOnly) break;
      if (tokens.length >= 120) return tokens;
    }
  }
  return tokens;
}

function pathTokens(input: string, params: TokenizerParams): Token[] {
  const delimiter = params.delimiter || '/';
  // Offsets come from a scan rather than a search. `indexOf` returned the first
  // occurrence, so a repeated segment (`/api/v1/api/v1`) highlighted the wrong
  // span; and the forward branch reported `start: 0` for every token while
  // joining on a hardcoded '/' that ignored the configured delimiter.
  const pieces: { text: string; start: number }[] = [];
  let cursor = 0;
  for (const raw of input.split(delimiter)) {
    if (raw) pieces.push({ text: raw, start: cursor });
    cursor += raw.length + delimiter.length;
  }
  if (pieces.length === 0) return [];

  // The span runs to the last piece's real end: the token text drops empty
  // segments (`a//b` reads `a/b`), so `start + text.length` stopped short.
  const endOf = (piece: { text: string; start: number }) => piece.start + piece.text.length;
  const spanFrom = (start: number, end: number, text: string): Token => ({
    text,
    start,
    end,
    type: 'PATH',
  });

  if (params.reverse) {
    const last = endOf(pieces[pieces.length - 1]!);
    return pieces.map((piece, index) =>
      spanFrom(
        piece.start,
        last,
        pieces
          .slice(index)
          .map((p) => p.text)
          .join(delimiter),
      ),
    );
  }
  const first = pieces[0]!.start;
  return pieces.map((piece, index) =>
    spanFrom(
      first,
      endOf(piece),
      pieces
        .slice(0, index + 1)
        .map((p) => p.text)
        .join(delimiter),
    ),
  );
}

const BPE_MERGES = [
  'lo',
  'low',
  'er',
  'est',
  'new',
  'token',
  'ization',
  'ing',
  'the',
  're',
  'on',
  'model',
];

const WORDPIECE_VOCAB = new Set([
  'un',
  'aff',
  'able',
  'token',
  'ization',
  'model',
  'models',
  'search',
  'world',
  'hello',
  'ing',
  'pre',
  'split',
]);

/** Longest-first pieces for sentencepiece — sorted once at module load. */
const SENTENCEPIECE_PIECES = [
  'token',
  'ization',
  'without',
  'pre',
  'split',
  'ting',
  'model',
  'search',
].sort((a, b) => b.length - a.length);

/** `word` lowercased, with `at(i)` its offset in `word`: lowercasing can change length ('İ'). */
function lowered(word: string): { text: string; at: (index: number) => number } {
  const text = word.toLowerCase();
  if (text.length === word.length) return { text, at: (index) => index };
  const offsets: number[] = [];
  let lower = '';
  let offset = 0;
  for (const char of word) {
    const piece = char.toLowerCase();
    for (let i = 0; i < piece.length; i += 1) offsets.push(offset);
    lower += piece;
    offset += char.length;
  }
  offsets.push(offset);
  return { text: lower, at: (index) => offsets[index] ?? offset };
}

/** The whole code point at `cursor` (never half an emoji). */
function charAt(word: string, cursor: number): string {
  const code = word.codePointAt(cursor);
  return code === undefined ? '' : String.fromCodePoint(code);
}

/** First (longest) piece that matches at cursor — pieces must be longest-first. */
function longestPrefixAt(
  word: string,
  cursor: number,
  pieces: readonly string[],
): string | undefined {
  for (const piece of pieces) {
    if (word.startsWith(piece, cursor)) return piece;
  }
  return undefined;
}

function bpeTokens(input: string, maxMerges: number): Token[] {
  const preferredMerges = BPE_MERGES.slice(0, Math.max(0, maxMerges)).sort(
    (a, b) => b.length - a.length,
  );
  const tokens: Token[] = [];
  for (const match of input.matchAll(/\S+/gu)) {
    const { text: word, at } = lowered(match[0]);
    const base = match.index ?? 0;
    let cursor = 0;
    while (cursor < word.length) {
      const piece = longestPrefixAt(word, cursor, preferredMerges);
      const text = piece ?? charAt(word, cursor);
      const end = cursor + text.length;
      tokens.push({ text, start: base + at(cursor), end: base + at(end), type: 'MERGE' });
      cursor = end;
    }
  }
  return tokens;
}

function wordPieceTokens(input: string): Token[] {
  const tokens: Token[] = [];
  for (const match of input.matchAll(/[\p{L}\p{N}]+/gu)) {
    const { text: word, at } = lowered(match[0]);
    const base = match.index ?? 0;
    let cursor = 0;
    while (cursor < word.length) {
      let end = word.length;
      let found = '';
      while (end > cursor) {
        const candidate = word.slice(cursor, end);
        if (WORDPIECE_VOCAB.has(candidate)) {
          found = candidate;
          break;
        }
        end -= 1;
      }
      if (!found) {
        found = charAt(word, cursor);
        end = cursor + found.length;
      }
      tokens.push({
        text: cursor === 0 ? found : `##${found}`,
        start: base + at(cursor),
        end: base + at(end),
        type: cursor === 0 ? 'WORD' : 'CONTINUATION',
      });
      cursor = end;
    }
  }
  return tokens;
}

function sentencePieceTokens(input: string): Token[] {
  const tokens: Token[] = [];
  for (const match of input.matchAll(/[\p{L}\p{N}]+/gu)) {
    const { text: word, at } = lowered(match[0]);
    const base = match.index ?? 0;
    let cursor = 0;
    while (cursor < word.length) {
      const found = longestPrefixAt(word, cursor, SENTENCEPIECE_PIECES);
      const text = found ?? leadingChars(word.slice(cursor), 3);
      tokens.push({
        text: `${cursor === 0 ? '▁' : ''}${text}`,
        start: base + at(cursor),
        end: base + at(cursor + text.length),
        type: cursor === 0 ? 'WORD START' : 'PIECE',
      });
      cursor += text.length;
    }
  }
  return tokens;
}

export function simulateTokenizer(
  tokenizerId: TokenizerId,
  input: string,
  params: TokenizerParams,
): Simulation {
  if (!input) return { tokens: [] };
  switch (tokenizerId) {
    case 'standard':
      return { tokens: fromRegex(input, /[\p{L}\p{N}]+(?:\.[\p{L}\p{N}]+)*/gu, 'WORD') };
    case 'classic':
      return {
        tokens: fromRegex(
          input,
          /[\p{L}\p{N}._%+-]+@[\p{L}\p{N}.-]+\.[\p{L}]{2,}|[\p{L}\p{N}]+(?:[.-][\p{L}\p{N}]+)*/gu,
          'CLASSIC',
        ),
      };
    case 'keyword':
      return { tokens: [{ text: input, start: 0, end: input.length, type: 'KEYWORD' }] };
    case 'letter':
      return { tokens: fromRegex(input, /\p{L}+/gu, 'LETTER') };
    case 'whitespace':
      return { tokens: fromRegex(input, /\S+/gu, 'TEXT') };
    case 'ngram':
      return { tokens: ngrams(input, params.minGram, params.maxGram, false) };
    case 'edge-ngram':
      return { tokens: ngrams(input, params.minGram, params.maxGram, true) };
    case 'icu': {
      const Segmenter = (
        Intl as unknown as {
          Segmenter?: new (
            locales?: string | string[],
            options?: { granularity: 'word' },
          ) => {
            segment: (value: string) => Iterable<{
              segment: string;
              index: number;
              isWordLike?: boolean;
            }>;
          };
        }
      ).Segmenter;
      if (Segmenter) {
        const segmenter = new Segmenter(undefined, { granularity: 'word' });
        return {
          tokens: Array.from(segmenter.segment(input))
            .filter((segment) => segment.isWordLike)
            .map((segment) => ({
              text: segment.segment,
              start: segment.index,
              end: segment.index + segment.segment.length,
              type: 'WORD',
            })),
        };
      }
      return { tokens: fromRegex(input, /[\p{L}\p{N}]+/gu, 'WORD') };
    }
    case 'path-hierarchy':
      return { tokens: pathTokens(input, params) };
    case 'pattern': {
      if (input.length > MAX_CUSTOM_PATTERN_INPUT_LENGTH) {
        return {
          tokens: [],
          error: `Input is too long for custom regex tokenization (max ${MAX_CUSTOM_PATTERN_INPUT_LENGTH} characters).`,
        };
      }
      const safetyError = validateSafeRegexPattern(params.pattern);
      if (safetyError) {
        return { tokens: [], error: safetyError };
      }
      try {
        const result = splitTokens(
          input,
          new RegExp(params.pattern, 'u'),
          'PATTERN',
          MAX_CUSTOM_PATTERN_STEPS,
        );
        if (result.exceededSteps) {
          return {
            tokens: [],
            error: 'The delimiter expression matched too many times on this input.',
          };
        }
        return { tokens: result.tokens };
      } catch {
        return { tokens: [], error: 'The delimiter expression is not valid.' };
      }
    }
    case 'simple-pattern':
      return { tokens: fromRegex(input, /[^\s]+/gu, 'MATCH') };
    case 'simple-pattern-split':
      return { tokens: splitTokens(input, /[\s]+/u, 'SPLIT').tokens };
    case 'uax29-url-email':
      return {
        tokens: fromRegex(
          input,
          /(?:https?|ftp|file):\/\/[^\s]+|[\p{L}\p{N}._%+-]+@[\p{L}\p{N}.-]+\.[\p{L}]{2,}|(?:\d{1,3}\.){3}\d{1,3}|[\p{L}\p{N}]+/gu,
          'UAX29',
        ).map((token) => ({
          ...token,
          type: token.text.includes('://') ? 'URL' : token.text.includes('@') ? 'EMAIL' : 'WORD',
        })),
      };
    case 'bpe':
      return { tokens: bpeTokens(input, params.merges) };
    case 'byte-level-bpe':
      return {
        tokens: fromRegex(input, /\s?[\p{L}\p{N}]+|\s?[^\s\p{L}\p{N}]/gu, 'BYTE PIECE').map(
          (token) => ({ ...token, text: token.text.replace(/^\s/, 'Ġ') }),
        ),
      };
    case 'wordpiece':
      return { tokens: wordPieceTokens(input) };
    case 'sentencepiece-unigram':
      return { tokens: sentencePieceTokens(input) };
    case 'opennlp':
      return {
        tokens: fromRegex(
          input,
          /(?:[A-Z]\.){2,}|(?:[A-Z][a-z]{0,3}\.)|\d+(?::\d+)?|[\p{L}]+(?:['’][\p{L}]+)?|[^\s\p{L}\p{N}]/gu,
          'MODEL TOKEN',
        ),
      };
  }
}
