/** Sidebar library/map highlight key — course, topic, or map course. */
export function browseNavKey(
  trackId: string,
  categoryId: string | null | undefined,
  map: boolean,
): string {
  if (map) return `map:${trackId}`;
  if (categoryId) return `topic:${trackId}:${categoryId}`;
  return `course:${trackId}`;
}

export function parseBrowseNavKey(key: string | null): {
  trackId: string | null;
  categoryId: string | null;
  map: boolean;
} {
  if (!key) return { trackId: null, categoryId: null, map: false };
  if (key.startsWith('map:')) return { trackId: key.slice(4), categoryId: null, map: true };
  if (key.startsWith('course:')) return { trackId: key.slice(7), categoryId: null, map: false };
  if (key.startsWith('topic:')) {
    const rest = key.slice(6);
    const split = rest.indexOf(':');
    if (split < 0) return { trackId: rest, categoryId: null, map: false };
    return { trackId: rest.slice(0, split), categoryId: rest.slice(split + 1), map: false };
  }
  return { trackId: null, categoryId: null, map: false };
}
