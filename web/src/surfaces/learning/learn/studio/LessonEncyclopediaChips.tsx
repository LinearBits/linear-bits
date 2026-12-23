import { useMemo } from 'react';
import { LibraryIcon } from 'lucide-react';
import type { EncyclopediaEntryName } from '@/content/encyclopediaLessonLinks';
import { useLiveTechSkills } from '@/content/techSkillsLive';
import { navigateToAppUrl, pagePath } from '@/lib/navigation/appRoute';
import { cn } from '@/lib/utils/cn';
import { accountQuery, useAccountQuery } from '@/platform/api/query/accountQuery';
import { TechSkillHoverTrigger } from '@/components/shared/TechSkillHoverCard';

const NO_ENTRIES: readonly EncyclopediaEntryName[] = [];

/**
 * The Tech Encyclopedia entries that link to this lesson. The link table and
 * the entry names load after the lesson paints, so the lesson route's bundle
 * carries neither. Hovering a chip surfaces the rich Encyclopedia hover card
 * whenever live skill data is already loaded in the session.
 */
export function LessonEncyclopediaChips({
  lessonId,
  className = 'mb-2',
}: {
  lessonId: string;
  className?: string;
}) {
  const { skills: liveSkills } = useLiveTechSkills();
  const skillById = useMemo(
    () => new Map(liveSkills.map((skill) => [skill.id, skill])),
    [liveSkills],
  );
  const entriesQuery = useMemo(
    () =>
      accountQuery<readonly EncyclopediaEntryName[]>(
        ['learning', 'lesson-encyclopedia-chips', lessonId],
        () =>
          import('@/content/encyclopediaLessonLinks')
            .then(({ encyclopediaEntriesForLesson }) => encyclopediaEntriesForLesson(lessonId))
            // An optional row: when the encyclopedia cannot load, the lesson simply omits it.
            .catch(() => NO_ENTRIES),
        { staleTime: Infinity },
      ),
    [lessonId],
  );
  const entriesResult = useAccountQuery(entriesQuery);
  const entries = entriesResult.data ?? NO_ENTRIES;
  if (!entries.length) return null;
  return (
    <nav
      className={cn('flex flex-wrap items-center gap-1.5 text-xs text-ink3', className)}
      aria-label="In the Tech Encyclopedia"
    >
      <LibraryIcon className="size-3.5" aria-hidden="true" />
      {entries.map((entry) => {
        const href = `${pagePath('tech')}/${encodeURIComponent(entry.id)}`;
        const liveSkill = skillById.get(entry.id);
        const link = (
          <a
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
        if (!liveSkill) {
          return <span key={entry.id}>{link}</span>;
        }
        return (
          <TechSkillHoverTrigger
            key={entry.id}
            skill={liveSkill}
            href={href}
            onNavigate={(skillId) =>
              navigateToAppUrl(`${pagePath('tech')}/${encodeURIComponent(skillId)}`)
            }
            onOpenQuestions={(skillId) =>
              navigateToAppUrl(`${pagePath('tech')}/${encodeURIComponent(skillId)}?tab=theory`)
            }
          >
            {link}
          </TechSkillHoverTrigger>
        );
      })}
    </nav>
  );
}
