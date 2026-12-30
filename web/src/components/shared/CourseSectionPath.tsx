import { BookOpenIcon, ChevronRightIcon } from 'lucide-react';
import type { MouseEventHandler } from 'react';
import { pagePath } from '@/lib/navigation/appRoute';

type PathPart = { id: string; title: string };

const pathLink =
  'inline-flex min-h-8 min-w-0 items-center rounded px-1 text-ink2 hover:bg-muted hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-accent pointer-coarse:min-h-11';

export function CourseSectionPath({
  appLink,
  course,
  section,
  inSyllabus = false,
  onCourse,
}: {
  appLink: (
    href: string,
    onFollow?: () => void,
  ) => { href: string; onClick: MouseEventHandler<HTMLAnchorElement> };
  course: PathPart;
  section?: PathPart | undefined;
  inSyllabus?: boolean;
  onCourse?: () => void;
}) {
  const courseHref = `${pagePath('course')}/${encodeURIComponent(course.id)}`;
  const sectionHref = section && `${courseHref}?${new URLSearchParams({ chapter: section.id })}`;
  return (
    <nav
      aria-label="Course location"
      className="sticky top-0 z-10 flex shrink-0 items-center gap-1 border-b border-edge bg-panel px-3 text-xs sm:px-4"
    >
      <BookOpenIcon className="size-4 shrink-0 text-ink2" aria-hidden="true" />
      <ol className="m-0 flex min-w-0 list-none items-center gap-1 p-0">
        <li className="min-w-0">
          {inSyllabus && !section ? (
            <span
              aria-current="page"
              className="flex min-h-8 items-center px-1 font-semibold text-ink"
            >
              {course.title}
            </span>
          ) : (
            <a {...appLink(courseHref, onCourse)} className={pathLink} title={course.title}>
              <span className="line-clamp-2">{course.title}</span>
            </a>
          )}
        </li>
        {section && sectionHref ? (
          <li className="flex min-w-0 items-center gap-1">
            <ChevronRightIcon
              className="size-3 shrink-0 text-ink3 rtl:rotate-180"
              aria-hidden="true"
            />
            {inSyllabus ? (
              <span aria-current="location" className="line-clamp-2 py-1 font-semibold text-ink">
                {section.title}
              </span>
            ) : (
              <a {...appLink(sectionHref)} className={pathLink} title={section.title}>
                <span className="line-clamp-2 font-semibold text-ink">{section.title}</span>
              </a>
            )}
          </li>
        ) : null}
      </ol>
    </nav>
  );
}
