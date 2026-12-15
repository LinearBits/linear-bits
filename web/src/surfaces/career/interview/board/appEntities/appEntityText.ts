/** Small text helpers shared by the app-entity adapters. */

function normalizeText(text: string): string {
  return text.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
}

/**
 * Entries matching every word of `query`, best first: a title that starts with
 * the query, then a title word, then any field. Ties keep input order. An
 * empty query returns the first `limit` entries.
 */
export function rankByText<T>(
  entries: readonly T[],
  query: string,
  fields: (entry: T) => readonly (string | undefined)[],
  limit: number,
): T[] {
  const tokens = normalizeText(query).split(/\s+/).filter(Boolean);
  if (!tokens.length) return entries.slice(0, limit);
  const scored: { entry: T; score: number; order: number }[] = [];
  entries.forEach((entry, order) => {
    const [title = '', ...rest] = fields(entry).map((field) => normalizeText(field ?? ''));
    const other = rest.join(' ');
    let score = 0;
    for (const token of tokens) {
      if (title.startsWith(token)) score += 6;
      else if (title.split(/[\s/-]+/).some((word) => word.startsWith(token))) score += 4;
      else if (title.includes(token)) score += 3;
      else if (other.includes(token)) score += 1;
      else return;
    }
    scored.push({ entry, score, order });
  });
  return scored
    .sort((a, b) => b.score - a.score || a.order - b.order)
    .slice(0, limit)
    .map(({ entry }) => entry);
}

/** "two-sum-sorted" → "Two Sum Sorted": a placeholder title until the entity loads. */
export function humanizeId(id: string): string {
  const tail = id.split('/').pop() ?? id;
  return tail
    .replace(/[-_]+/g, ' ')
    .replace(/\b\w/g, (letter) => letter.toUpperCase())
    .trim()
    .slice(0, 100);
}

/** The one path segment after a page's root (`/learn/tech/{id}`), decoded; null otherwise. */
export function pageTail(url: URL, root: string): string | null {
  const prefix = `${root.replace(/\/$/, '')}/`;
  if (!url.pathname.startsWith(prefix)) return null;
  const tail = url.pathname.slice(prefix.length).replace(/\/$/, '');
  if (!tail || tail.includes('/')) return null;
  try {
    return decodeURIComponent(tail);
  } catch {
    return null;
  }
}
