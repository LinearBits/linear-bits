import { leadingChars } from './codePoints';

/** First+last initial (or first two letters of a single name); "?" for empty input. */
export function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return leadingChars(parts[0]!, 2).toUpperCase();
  return (leadingChars(parts[0]!, 1) + leadingChars(parts[parts.length - 1]!, 1)).toUpperCase();
}
