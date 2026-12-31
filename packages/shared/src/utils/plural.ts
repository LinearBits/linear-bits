/** The singular or plural noun for count: `plural(1, 'problem')` -> "problem". */
export function plural(count: number, one: string, many?: string): string {
  return count === 1 ? one : (many ?? `${one}s`);
}

/** Count and noun together: `countLabel(1, 'problem')` -> "1 problem". */
export function countLabel(count: number, one: string, many?: string): string {
  const n = Number.isFinite(count) ? count : 0;
  return `${n} ${plural(n, one, many)}`;
}
