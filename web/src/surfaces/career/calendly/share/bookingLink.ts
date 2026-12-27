/** The booking link with the guest's details, or the embed's theme, added to it. */
export function withParams(base: string, params: Readonly<Record<string, string>>): string {
  try {
    const isRelative = !/^https?:\/\//.test(base);
    const fallbackOrigin =
      typeof window !== 'undefined' && window.location.origin && window.location.origin !== 'null'
        ? window.location.origin
        : 'http://localhost';
    const url = new URL(base, fallbackOrigin);
    for (const [key, value] of Object.entries(params)) {
      if (value.trim()) url.searchParams.set(key, value.trim());
    }
    return isRelative ? `${url.pathname}${url.search}${url.hash}` : url.toString();
  } catch {
    return base;
  }
}

/** Escape a value for an HTML attribute or text node in a pasted snippet. */
export function snippetText(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
