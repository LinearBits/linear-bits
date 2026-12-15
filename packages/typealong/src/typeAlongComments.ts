/**
 * Comment-span detection for Type-along auto-skip.
 *
 * Walks the full source (string-aware) so `//`, `#` (language-gated), and
 * `/* … *\/` spans — including multi-line block comments — are marked. The
 * engine treats marked indices like whitespace: the caret never lands on them
 * and they do not count toward meaningful length / progress.
 */

import { normalizeEditorLanguage } from './internal';

const HASH_COMMENT_LANGS = new Set([
  'python',
  'py',
  'ruby',
  'rb',
  'sh',
  'bash',
  'shell',
  'zsh',
  'perl',
  'r',
  'yaml',
  'yml',
  'toml',
  'coffee',
  'makefile',
  'dockerfile',
]);

/**
 * True when `#` starts a line comment in `lang`. Resolves aliases first: a raw
 * lookup missed `python3` (and any padded/upper-case id), so a Python solution
 * tagged that way made its `# comments` typeable and treated `//` floor
 * division as a comment.
 */
export function isHashCommentLang(lang?: string): boolean {
  if (!lang) return false;
  const raw = lang.trim().toLowerCase();
  return HASH_COMMENT_LANGS.has(raw) || HASH_COMMENT_LANGS.has(normalizeEditorLanguage(raw));
}

export function isGoRawBacktickLang(lang?: string): boolean {
  if (!lang) return false;
  const raw = lang.trim().toLowerCase();
  return raw === 'go' || raw === 'golang' || normalizeEditorLanguage(raw) === 'go';
}

function isStatementStart(source: string, index: number): boolean {
  let k = index - 1;
  while (k >= 0 && source[k] !== '\n') {
    if (source[k] !== ' ' && source[k] !== '\t' && source[k] !== '\r') return false;
    k -= 1;
  }
  return true;
}

/**
 * Per-character mask: `true` means the glyph is inside a comment and should be
 * auto-skipped. Length equals `source.length`. String literals are never marked
 * (so `"//"` and `'# note'` stay typeable).
 */
export function buildCommentMask(source: string, lang?: string): boolean[] {
  const n = source.length;
  const mask = new Array<boolean>(n).fill(false);
  const hashComment = isHashCommentLang(lang);
  const goRawBacktick = isGoRawBacktickLang(lang);
  let i = 0;

  while (i < n) {
    const c = source[i]!;

    // Python triple-quoted strings and docstrings (`"""..."""` / `'''...'''`).
    if (hashComment && (c === '"' || c === "'") && source[i + 1] === c && source[i + 2] === c) {
      const delim = c + c + c;
      const isDocstring = isStatementStart(source, i);
      const start = i;
      i += 3;
      while (i < n) {
        if (source[i] === '\\') {
          i = Math.min(n, i + 2);
          continue;
        }
        if (source.startsWith(delim, i)) {
          i += 3;
          break;
        }
        i++;
      }
      if (isDocstring) {
        for (let k = start; k < i; k++) mask[k] = true;
      }
      continue;
    }

    // Strings first so comment markers inside quotes stay typeable.
    if (c === '"' || c === "'" || c === '`') {
      const quote = c;
      const rawBacktick = quote === '`' && goRawBacktick;
      i++;
      while (i < n) {
        if (source[i] === '\\' && !rawBacktick) {
          i += 2;
          continue;
        }
        if (source[i] === quote) {
          i++;
          break;
        }
        i++;
      }
      continue;
    }

    // Line comment: // — not in hash-comment languages, where `//` is
    // Python's floor division (`mid = (lo + hi) // 2`), not a comment.
    if (c === '/' && source[i + 1] === '/' && !hashComment) {
      while (i < n && source[i] !== '\n') {
        mask[i] = true;
        i++;
      }
      continue;
    }

    // Line comment: # (language-gated)
    if (c === '#' && hashComment) {
      while (i < n && source[i] !== '\n') {
        mask[i] = true;
        i++;
      }
      continue;
    }

    // Block comment: /* … */ (C-family only, like `//`)
    if (c === '/' && source[i + 1] === '*' && !hashComment) {
      mask[i] = true;
      if (i + 1 < n) mask[i + 1] = true;
      i += 2;
      while (i < n && !(source[i] === '*' && source[i + 1] === '/')) {
        mask[i] = true;
        i++;
      }
      if (i < n) {
        mask[i] = true;
        if (i + 1 < n) mask[i + 1] = true;
        i += 2;
      }
      continue;
    }

    i++;
  }

  return mask;
}
