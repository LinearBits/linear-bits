import { useMemo } from 'react';
import type { EncyclopediaEntryName } from '@/content/encyclopediaLessonLinks';
import { accountQuery, useAccountQuery } from '@/platform/api/query/accountQuery';

const NO_ENTRIES: readonly EncyclopediaEntryName[] = [];

export function useLessonEncyclopediaEntries(lessonId: string) {
  const query = useMemo(
    () =>
      accountQuery<readonly EncyclopediaEntryName[]>(
        ['learning', 'lesson-encyclopedia-chips', lessonId],
        () =>
          import('@/content/encyclopediaLessonLinks')
            .then(({ encyclopediaEntriesForLesson }) => encyclopediaEntriesForLesson(lessonId))
            .catch(() => NO_ENTRIES),
        { staleTime: Infinity },
      ),
    [lessonId],
  );
  return useAccountQuery(query).data ?? NO_ENTRIES;
}
