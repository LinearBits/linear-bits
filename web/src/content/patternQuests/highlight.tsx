import type { ReactNode } from 'react';
import { escapeRegExp } from '@linearbits/shared/escapeRegExp';

function patternForHighlights(highlights: readonly string[]): RegExp | null {
  const tokens = highlights
    .map((h) => h.trim())
    .filter(Boolean)
    .sort((a, b) => b.length - a.length);
  return tokens.length ? new RegExp(`(${tokens.map(escapeRegExp).join('|')})`, 'gi') : null;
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
