/** Uppercase the first character of a string, leaving empty strings unchanged. */
export function capitalize(text: string): string {
  return text ? `${text[0]!.toUpperCase()}${text.slice(1)}` : '';
}

/** Convert text into an ASCII kebab-case slug, optionally capped to maxLength characters. */
export function slugify(raw: string, maxLength?: number): string {
  const slug = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return maxLength === undefined ? slug : slug.slice(0, maxLength);
}
