/** Narrow unknown JSON to a plain object — arrays and null are NOT records. */
export function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}
