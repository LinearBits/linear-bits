/** The trimmed string, or null when the value is not a string or trims to nothing. */
export function trimToNull(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed || null;
}
