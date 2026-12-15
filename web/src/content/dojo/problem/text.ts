/** Trimmed, whitespace-collapsed text, or null when there is nothing to show. */
export function cleanText(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const normalized = value.trim().replace(/\s+/g, ' ');
  return normalized || null;
}

/** The first candidate that cleans to something non-empty. */
export function firstText(...values: unknown[]): string | null {
  for (const value of values) {
    const normalized = cleanText(value);
    if (normalized) return normalized;
  }
  return null;
}
