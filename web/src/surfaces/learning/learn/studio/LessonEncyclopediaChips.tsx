import { useEffect, useState } from 'react';
import { Library } from 'lucide-react';
import type { EncyclopediaEntryName } from '@/content/encyclopediaLessonLinks';
import { navigateToAppUrl, pagePath } from '@/lib/navigation/appRoute';
import { cn } from '@/lib/utils/cn';

const NO_ENTRIES: readonly EncyclopediaEntryName[] = [];

/**
 * The Tech Encyclopedia entries that link to this lesson. The link table and
 * the entry names load after the lesson paints, so the lesson route's bundle
 * carries neither.
 */
export function LessonEncyclopediaChips({
  lessonId,
  className = 'mb-2',
}: {
  lessonId: string;
  className?: string;
}) {
  // Kept with the lesson they belong to: paging between lessons keeps this
  // mounted, and one lesson's entries must never show on the next.
  const [found, setFound] = useState<{
    readonly lessonId: string;
    readonly entries: readonly EncyclopediaEntryName[];
  } | null>(null);

  useEffect(() => {
    let live = true;
    import('@/content/encyclopediaLessonLinks')
      .then(({ encyclopediaEntriesForLesson }) => encyclopediaEntriesForLesson(lessonId))
      .then(
        (entries) => {
          if (live) setFound({ lessonId, entries });
        },
        // An optional row: when the encyclopedia cannot load, the lesson simply omits it.
        () => undefined,
      );
    return () => {
      live = false;
    };
  }, [lessonId]);

  const entries = found?.lessonId === lessonId ? found.entries : NO_ENTRIES;
  if (!entries.length) return null;
  return (
    <nav
      className={cn('flex flex-wrap items-center gap-1.5 text-xs text-ink3', className)}
      aria-label="In the Tech Encyclopedia"
    >
      <Library className="size-3.5" aria-hidden="true" />
      {entries.map((entry) => {
        const href = `${pagePath('tech')}/${encodeURIComponent(entry.id)}`;
        return (
          <a
            key={entry.id}
            href={href}
            onClick={(event) => {
              if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey) return;
              event.preventDefault();
              navigateToAppUrl(href);
            }}
            className="rounded bg-panel2 px-2 py-0.5 text-ink2 transition-colors hover:text-accent"
          >
            {entry.name}
          </a>
        );
      })}
    </nav>
  );
}
