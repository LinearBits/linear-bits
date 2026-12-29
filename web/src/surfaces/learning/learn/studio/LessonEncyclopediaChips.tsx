import { useEffect, useMemo, useRef } from 'react';
import { LibraryIcon } from 'lucide-react';
import { useLessonEncyclopediaEntries } from '@/hooks/useLessonEncyclopediaEntries';
import { useLiveTechSkills } from '@/content/techSkillsLive';
import { navigateToAppUrl, pagePath } from '@/lib/navigation/appRoute';
import { cn } from '@/lib/utils/cn';
import { TechSkillHoverTrigger } from '@/components/shared/TechSkillHoverCard';
import { QuestionPractice } from '@/hooks/techPrep/QuestionPractice';
import { useRelatedQuestion } from '@/hooks/techPrep/useInterviewQuestions';
import { useQuestionHandoff } from '@/hooks/techPrep/useQuestionHandoff';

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
  const entries = useLessonEncyclopediaEntries(lessonId);
  const question = useRelatedQuestion(lessonId);
  const { returning, openBank } = useQuestionHandoff(lessonId, question);
  const disclosure = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    if (returning && disclosure.current) disclosure.current.open = true;
  }, [returning]);
  if (!entries.length && !question) return null;
  return (
    <>
      {question && (
        <details className="mb-2 text-xs" key={question.id} ref={disclosure}>
          <summary className="cursor-pointer font-semibold text-accent">
            Interview Questions
          </summary>
          <QuestionPractice skillId={question.skill.id} question={question} onOpenBank={openBank} />
        </details>
      )}
      {entries.length > 0 && (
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
                  if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey)
                    return;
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
      )}
    </>
  );
}
