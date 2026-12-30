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
  day = '',
): JournalEntry[] {
  const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
  const shown = entries.filter((entry) => {
    if (language && entry.language !== language) return false;
    if (missingOnly && entry.invariantNote.trim()) return false;
    if (day && new Date(entry.updatedAt).toDateString() !== day) return false;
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

export function dailyActivity(entries: readonly JournalEntry[], today: Date) {
  const counts = new Map<string, number>();
  for (const entry of entries) {
    const day = new Date(entry.updatedAt).toDateString();
    counts.set(day, (counts.get(day) ?? 0) + 1);
  }
  return Array.from({ length: 7 }, (_, index) => {
    const date = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 6 + index);
    const key = date.toDateString();
    return { date, key, count: counts.get(key) ?? 0 };
  });
}

export function oldestMissingInvariant(entries: readonly JournalEntry[]) {
  let oldest: JournalEntry | undefined;
  for (const entry of entries) {
    if (entry.invariantNote.trim()) continue;
    if (!oldest || updatedAt(entry) < updatedAt(oldest)) oldest = entry;
  }
  return oldest;
}

/** The entry a `?item=` deep link (from Global Search) asks to open, if any. */
export function queryItemId(search: string | undefined): string | null {
  if (!search) return null;
  const raw = new URLSearchParams(search).get('item')?.trim();
  return raw ? raw : null;
}
