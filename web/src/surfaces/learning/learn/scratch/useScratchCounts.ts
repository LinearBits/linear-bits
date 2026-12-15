import { useMemo } from 'react';
import { useBookmarkCount } from '@/store/persistence/bookmarks';
import { useDistinctTagCount } from '@/store/persistence/problemTags';
import { useWrittenNoteCount } from '@/store/persistence/notes';

export interface ScratchCounts {
  /** Bookmarked problems. */
  saved: number;
  /** Distinct learner tags. */
  tags: number;
  /** Non-empty per-problem notes (the scratch note itself is not a "note"). */
  notes: number;
}

/** Live totals for everything the scratch pad collects. */
export function useScratchCounts(): ScratchCounts {
  const saved = useBookmarkCount();
  const tags = useDistinctTagCount();
  const notes = useWrittenNoteCount();
  return useMemo(() => ({ saved, tags, notes }), [saved, tags, notes]);
}
