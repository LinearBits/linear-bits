export function plural(count: number, one: string, many?: string): string {
  return count === 1 ? one : (many ?? `${one}s`);
}

export function countLabel(count: number, one: string, many?: string): string {
  const n = Number.isFinite(count) ? count : 0;
  return `${n} ${plural(n, one, many)}`;
}
