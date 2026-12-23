import { useId, type ReactNode } from 'react';
import { ChevronDownIcon } from 'lucide-react';
import { CompanyAvatar, companyLogoUrl } from '@/components/shared/CompanyAvatar';
import { getInterviewCompany } from '@/content/interviewCompanies';
import { microCodingLogo } from '@/content/microCodingLogos';
import type { BrowseTrack, TrackId } from '@/content/taxonomy';
import type { Difficulty } from '@/content/types';
import { cn } from '@/lib/utils/cn';
import { courseIcon } from '@/surfaces/learning/sync/courseIcon';
import { LibraryFilterGlyph } from './LibraryFilterGlyph';
import { RailCount as Count } from './StudioLibraryRailPrimitives';

const DIFFICULTY_LEVEL: Readonly<Record<Difficulty, 1 | 2 | 3>> = { Easy: 1, Medium: 2, Hard: 3 };

/** The sidebar's own course mark: a brand logo for the micro-coding tracks, else its icon. */
export function CourseMark({ course }: { course: BrowseTrack }) {
  const Logo = microCodingLogo(course.id);
  if (Logo) return <Logo className="studio-gallery-rail__course-mark" />;
  const Icon = courseIcon(course.icon);
  return <Icon className="studio-gallery-rail__course-mark" strokeWidth={1.85} aria-hidden />;
}

/** The logo the table's company tags use; a plain dot for a company without one. */
export function CompanyMark({ id }: { id: string }) {
  const company = getInterviewCompany(id);
  if (!company || !companyLogoUrl(company.id)) {
    return <span className="studio-gallery-rail__dot" aria-hidden />;
  }
  return <CompanyAvatar company={company} className="studio-gallery-rail__logo" />;
}

export function Segment({
  pressed,
  onClick,
  mark,
  label,
  count,
}: {
  pressed: boolean;
  onClick: () => void;
  mark: ReactNode;
  label: string;
  count: number | undefined;
}) {
  const countId = useId();
  return (
    <button
      tabIndex={0}
      type="button"
      className="studio-gallery-rail__segment"
      aria-pressed={pressed}
      aria-describedby={count == null ? undefined : countId}
      onClick={onClick}
    >
      <span className="studio-gallery-rail__segment-head">
        {mark}
        <span className="studio-gallery-rail__segment-label">{label}</span>
      </span>
      <Count n={count} id={countId} />
    </button>
  );
}

export function DifficultyTile({
  difficulty,
  pressed,
  onClick,
  count,
}: {
  difficulty: Difficulty;
  pressed: boolean;
  onClick: () => void;
  count: number | undefined;
}) {
  const countId = useId();
  return (
    <button
      tabIndex={0}
      type="button"
      className={cn('studio-gallery-rail__tile', `is-${difficulty.toLowerCase()}`)}
      data-empty={count === 0 ? 'true' : undefined}
      aria-pressed={pressed}
      aria-describedby={count == null ? undefined : countId}
      onClick={onClick}
    >
      <span className="studio-gallery-rail__tile-label">
        <LibraryFilterGlyph
          id="difficulty"
          level={DIFFICULTY_LEVEL[difficulty]}
          className="studio-gallery-rail__tile-glyph"
        />
        {difficulty}
      </span>
      <Count n={count} id={countId} />
    </button>
  );
}

export function ActiveBadge({ count }: { count: number }) {
  if (count === 0) return null;
  return (
    <span className="studio-gallery-rail__badge">
      {count}
      <span className="sr-only"> active</span>
    </span>
  );
}

export function CourseTreeBranch({
  course,
  topics,
  trackId,
  categoryId,
  topicNeedle,
  onPickCourse,
  onPickTopic,
}: {
  course: BrowseTrack;
  topics: readonly { id: string; title: string }[];
  trackId: TrackId | null;
  categoryId: string | null;
  topicNeedle: string;
  onPickCourse: (trackId: TrackId | null) => void;
  onPickTopic: (categoryId: string) => void;
}) {
  const active = trackId === course.id;
  const open = topicNeedle ? topics.length > 0 : active;
  return (
    <div className="studio-gallery-rail__branch">
      <button
        tabIndex={0}
        type="button"
        className="studio-gallery-rail__option is-course"
        aria-pressed={active && !categoryId}
        data-trail={active && categoryId ? 'true' : undefined}
        onClick={() => onPickCourse(active && !categoryId ? null : course.id)}
      >
        <CourseMark course={course} />
        <span className="studio-gallery-rail__option-label">{course.title}</span>
        <ChevronDownIcon
          className={cn('studio-gallery-rail__caret', open && 'is-open')}
          aria-hidden
        />
      </button>
      {open ? (
        <div className="studio-gallery-rail__children">
          {topics.map((topic) => (
            <button
              tabIndex={0}
              key={topic.id}
              type="button"
              className="studio-gallery-rail__option is-topic"
              aria-pressed={categoryId === topic.id}
              onClick={() =>
                categoryId === topic.id ? onPickCourse(trackId) : onPickTopic(topic.id)
              }
            >
              <span className="studio-gallery-rail__option-label">{topic.title}</span>
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
