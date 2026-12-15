function unsignedBinary(n: number): string {
  const v = Number.isFinite(n) ? Math.floor(Math.abs(n)) : 0;
  return v === 0 ? '0' : v.toString(2);
}

/** MSB-first binary digits as strings (minimal width, or padded to `width`). */
export function toBitStrings(n: number, width?: number): string[] {
  const bits = unsignedBinary(n);
  if (width != null) {
    const w = Math.max(0, Math.floor(width));
    if (w === 0) return [];
    return bits.padStart(w, '0').slice(-w).split('');
  }
  return bits.split('');
}

/** MSB-first binary digits as 0/1 numbers, fixed `width` columns. */
export function toBitNumbers(n: number, width: number): number[] {
  return toBitStrings(n, width).map((bit) => (bit === '1' ? 1 : 0));
}

/** Exponent as MSB-first bit string, e.g. 13 → ["1","1","0","1"]. */
export function exponentBitStrings(exp: number): string[] {
  if (!Number.isFinite(exp) || exp <= 0) return ['0'];
  return unsignedBinary(exp).split('');
}
