/**
 * Escape text for insertion into HTML element content (`&`, `<`, `>`).
 *
 * Ampersand is replaced first so existing entity-like text such as `&lt;`
 * round-trips literally as `&amp;lt;` rather than collapsing into `<`.
 */
export function escapeHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/**
 * Escape text for safe use in HTML content or quoted attributes
 * (`&`, `<`, `>`, `"`, `'`).
 */
export function escapeHtmlAttribute(text: string): string {
  return escapeHtml(text).replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
