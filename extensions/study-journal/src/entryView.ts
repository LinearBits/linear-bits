import { entryMatches, type JournalEntry } from './journalClient';

export type EntrySort = 'recent' | 'az' | 'verified';

export const ENTRY_SORTS: readonly EntrySort[] = ['recent', 'az', 'verified'];

const updatedAt = (entry: JournalEntry) => Date.parse(entry.updatedAt) || 0;

/** A language or missing-invariant filter narrows the same entries as the text search. */
export function visibleEntries(
  entries: readonly JournalEntry[],
  query: string,
  sort: EntrySort,
  language = '',
  missingOnly = false,
): JournalEntry[] {
  const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
  const shown = entries.filter((entry) => {
    if (language && entry.language !== language) return false;
    if (missingOnly && entry.invariantNote.trim()) return false;
    return terms.every((term) => entryMatches(entry, term));
  });
  return shown.sort((a, b) => {
    if (sort === 'az') return a.itemId.localeCompare(b.itemId);
    if (sort === 'verified') {
      const difference = (b.verifiedSolves ?? 0) - (a.verifiedSolves ?? 0);
      if (difference) return difference;
    }
    return updatedAt(b) - updatedAt(a);
  });
}

/** The entry a `?item=` deep link (from Global Search) asks to open, if any. */
export function queryItemId(search: string | undefined): string | null {
  if (!search) return null;
  const raw = new URLSearchParams(search).get('item')?.trim();
  return raw ? raw : null;
}
