/** Escape a value for a double-quoted HTML / SVG attribute (sketch export, doc links). */
export function escapeAttr(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
}
