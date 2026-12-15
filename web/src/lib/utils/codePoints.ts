/**
 * Leading characters by code point. `slice` counts UTF-16 units, so cutting a
 * name or a clipped preview there can leave half an emoji (a lone surrogate)
 * that renders as a broken glyph.
 */
export function leadingChars(text: string, count: number): string {
  return Array.from(text).slice(0, Math.max(0, count)).join('');
}
