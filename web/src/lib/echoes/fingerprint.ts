/**
 * Structural fingerprint for a code block.
 *
 * The goal is *rename invariance*: `a[i], a[j] = a[j], a[i]` and
 * `x[p], x[q] = x[q], x[p]` must fingerprint identically, while a genuinely
 * different statement must not. We tokenize into a canonical shape — keywords
 * kept verbatim, every identifier collapsed to `n`, numbers to `0`, strings to
 * `s`, and each operator/bracket kept literally — then hash it (FNV-1a → hex).
 *
 * Pure and framework-free so both the build extractor and the runtime lookup
 * can compute the same hash for a clicked block.
 */
import {
  isDigit,
  isKeyword,
  isWhitespace,
  isWordChar,
} from '@linearbits/typealong/typeAlongEngine';
import { isGoRawBacktickLang, isHashCommentLang } from '@linearbits/typealong/typeAlongComments';
import { fnv1a32 } from '@/lib/utils/fnv1a';

/**
 * Canonical token shape of a block: keywords verbatim, identifiers → `n`,
 * numbers → `0`, strings → `s`, operators/brackets literal, whitespace dropped.
 */
/**
 * Which comment markers to skip. In Python `//` is floor division (`n // 2`)
 * and in JS/TS `#` starts a private field (`this.#count`); treating either as
 * a comment dropped the rest of the line, so different statements shared a
 * fingerprint. With no language both are skipped, as before.
 */
function commentStyle(lang: string | undefined): { slash: boolean; hash: boolean } {
  const key = lang?.trim().toLowerCase();
  if (!key) return { slash: true, hash: true };
  // Same alias-aware table the Type-along comment mask uses, so `python3` is Python here too.
  const hash = isHashCommentLang(key);
  return { slash: !hash, hash };
}

function isDocstringStart(text: string, index: number): boolean {
  let k = index - 1;
  while (k >= 0 && text[k] !== '\n') {
    if (text[k] !== ' ' && text[k] !== '\t' && text[k] !== '\r') return false;
    k -= 1;
  }
  return true;
}

function shapeTokens(src: string, lang?: string): string[] {
  const text = src;
  const comments = commentStyle(lang);
  const goRawBacktick = isGoRawBacktickLang(lang);
  const out: string[] = [];
  let i = 0;
  const n = text.length;
  while (i < n) {
    const ch = text[i]!;
    if (isWhitespace(ch)) {
      i++;
      continue;
    }
    if (comments.hash && (ch === '"' || ch === "'") && text[i + 1] === ch && text[i + 2] === ch) {
      const delim = ch + ch + ch;
      const isDocstring = isDocstringStart(text, i);
      i += 3;
      while (i < n && !text.startsWith(delim, i)) {
        if (text[i] === '\\') i++;
        i++;
      }
      if (i < n) i += 3;
      if (!isDocstring) out.push('s');
      continue;
    }
    // String literal (handled BEFORE comments so `"//"` stays a string, not a
    // comment): ' ... ' | " ... " | ` ... `
    if (ch === '"' || ch === "'" || ch === '`') {
      const quote = ch;
      const rawBacktick = quote === '`' && goRawBacktick;
      i++;
      while (i < n && text[i] !== quote) {
        if (text[i] === '\\' && !rawBacktick) i++; // skip escaped char
        i++;
      }
      i++; // closing quote
      out.push('s');
      continue;
    }
    // Comments never perturb the shape — skip them entirely.
    if (comments.slash && ch === '/' && text[i + 1] === '/') {
      i += 2;
      while (i < n && text[i] !== '\n') i++;
      continue;
    }
    if (comments.hash && ch === '#') {
      i++;
      while (i < n && text[i] !== '\n') i++;
      continue;
    }
    if (comments.slash && ch === '/' && text[i + 1] === '*') {
      i += 2;
      while (i < n && !(text[i] === '*' && text[i + 1] === '/')) i++;
      i += 2;
      continue;
    }
    // Word: keyword kept, else identifier placeholder.
    if (isWordChar(ch) && !isDigit(ch)) {
      let j = i + 1;
      while (j < n && isWordChar(text[j]!)) j++;
      const word = text.slice(i, j);
      out.push(isKeyword(word) ? word : 'n');
      i = j;
      continue;
    }
    // Number — collapse a numeric literal, incl. one decimal part. Stops at
    // word chars and range dots so `0..n` → `0 . . n` and `5.toString()` → `0 . n ( )`.
    if (isDigit(ch)) {
      let j = i + 1;
      while (j < n && isDigit(text[j]!)) j++;
      if (text[j] === '.' && isDigit(text[j + 1] ?? '')) {
        j += 1;
        while (j < n && isDigit(text[j]!)) j++;
      }
      out.push('0');
      i = j;
      continue;
    }
    // Operator / punctuation — one char at a time (deterministic).
    out.push(ch);
    i++;
  }
  return out;
}

/** Canonical shape string (space-joined tokens). */
export function shapeString(src: string, lang?: string): string {
  return shapeTokens(src, lang).join(' ');
}

/** FNV-1a 32-bit hash as 8-char hex — stable across runs and machines. */
function fnv1a(str: string): string {
  return fnv1a32(str).toString(16).padStart(8, '0');
}

/** Structural fingerprint hash of a block. */
export function shapeHash(src: string, lang?: string): string {
  return fnv1a(shapeString(src, lang));
}

/** Count of meaningful (non-whitespace) tokens — used to reject trivial blocks. */
export function tokenCount(src: string, lang?: string): number {
  return shapeTokens(src, lang).length;
}
