import type { ReactNode } from 'react';
import { BookSectionShelf, type BookShelfSection } from '@/surfaces/learning/book';
import { revealLessonBookPage } from './lessonBookReveal';
import type { IndexedLessonBlock } from './lessonPagePartition';
import { LessonBookMasthead } from './LessonBookMasthead';
import { LessonBookPages } from './LessonBookPages';
import { countLabel } from '@/lib/utils/plural';

type LessonPosition = {
  current: number;
  total: number;
};

export type LessonBookViewProps = {
  bookId: string;
  titleId: string;
  title: string;
  summary?: string;
  topicTitle?: string;
  /** The course's title, for the notebook masthead's eyebrow tab. */
  courseTitle?: string;
  /** Lesson tags; the study row maps them to a Dojo game when the lesson names none. */
  tags?: readonly string[];
  microLanguage?: string;
  minutes?: number;
  position?: LessonPosition;
  isMicroCodingLesson: boolean;
  done: boolean;
  /** Marked read, but not complete until a snippet is typed along. */
  typeAlongPending?: boolean;
  onToggleComplete: () => void;
  left: IndexedLessonBlock[];
  right: IndexedLessonBlock[];
  renderBlock: (entry: IndexedLessonBlock) => ReactNode;
  guide: ReactNode;
  coach?: ReactNode;
  /** Replaces the default LessonBookMasthead (used by the notebook skin). */
  masthead?: ReactNode;
};

function pageLabel(entries: IndexedLessonBlock[], fallback: string): string {
  const heading = entries.find((entry) => entry.block.kind === 'heading');
  if (heading?.block.kind === 'heading') return heading.block.text;
  if (entries.some((entry) => entry.block.kind === 'code')) return 'Runnable practice';
  if (entries.some((entry) => entry.block.kind === 'table')) return 'Reference';
  return fallback;
}

export { revealLessonBookPage };

/** Facing-book layout: masthead, two-leaf pages, guide fallback. */
export function LessonBookView({
  bookId,
  titleId,
  title,
  summary,
  topicTitle,
  microLanguage,
  minutes,
  position,
  isMicroCodingLesson,
  done,
  typeAlongPending = false,
  onToggleComplete,
  left,
  right,
  renderBlock,
  guide,
  coach,
  masthead,
}: LessonBookViewProps) {
  const leftId = `${bookId}-left-page`;
  const rightId = `${bookId}-right-page`;
  const leftLabel = pageLabel(left, 'Concept page');
  const rightLabel = pageLabel(right, 'Practice page');
  const sections: BookShelfSection[] = [
    { id: 'left', label: leftLabel, detail: countLabel(left.length, 'block'), controlsId: leftId },
    {
      id: 'right',
      label: rightLabel,
      detail: countLabel(right.length, 'block'),
      controlsId: rightId,
    },
  ];

  const revealPage = (section: BookShelfSection) => {
    const target = section.controlsId ? document.getElementById(section.controlsId) : null;
    if (!target) return;
    revealLessonBookPage(target);
  };

  return (
    <>
      {masthead ?? (
        <LessonBookMasthead
          itemId={bookId}
          titleId={titleId}
          title={title}
          {...(summary ? { summary } : {})}
          {...(topicTitle ? { topicTitle } : {})}
          {...(microLanguage ? { microLanguage } : {})}
          {...(minutes ? { minutes } : {})}
          {...(position ? { position } : {})}
          isMicroCodingLesson={isMicroCodingLesson}
          done={done}
          typeAlongPending={typeAlongPending}
          onToggleComplete={onToggleComplete}
        />
      )}

      <BookSectionShelf
        sections={sections}
        ariaLabel="Lesson pages"
        resetKey={bookId}
        onSectionChange={revealPage}
      />

      {coach ? (
        <section aria-label="Lesson Coach tools" className="flex justify-end px-3 py-1">
          {coach}
        </section>
      ) : null}

      <div className="ws-scroll lesson-surface__scroll" data-book-scroll="content">
        <div className="lesson-layout lesson-layout--pages">
          <LessonBookPages
            titleId={titleId}
            leftId={leftId}
            rightId={rightId}
            leftLabel={`${leftLabel} page`}
            rightLabel={`${rightLabel} page`}
            left={left}
            right={right}
            renderBlock={renderBlock}
          />
          {guide}
        </div>
      </div>
    </>
  );
}
