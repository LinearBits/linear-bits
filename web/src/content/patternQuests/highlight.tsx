import type { ReactNode } from 'react';
import { escapeRegExp } from '@/lib/utils/escapeRegExp';

const highlightPatternCache = new WeakMap<readonly string[], RegExp | null>();

function patternForHighlights(highlights: readonly string[]): RegExp | null {
  if (highlightPatternCache.has(highlights)) {
    return highlightPatternCache.get(highlights) ?? null;
  }
  const tokens = highlights
    .map((h) => h.trim())
    .filter(Boolean)
    .sort((a, b) => b.length - a.length);
  const pattern = tokens.length
    ? new RegExp(`(${tokens.map(escapeRegExp).join('|')})`, 'gi')
    : null;
  highlightPatternCache.set(highlights, pattern);
  return pattern;
}

/** Wrap case-insensitive highlight matches in `<mark>`. */
export function highlightPrompt(prompt: string, highlights: string[]): ReactNode {
  if (!highlights.length) return prompt;
  const pattern = patternForHighlights(highlights);
  if (!pattern) return prompt;

  const parts = prompt.split(pattern);
  if (parts.length === 1) return prompt;

  // Splitting on a single capturing group places matched tokens at odd indices.
  return parts.map((part, i) => (i % 2 === 1 ? <mark key={i}>{part}</mark> : part));
}
