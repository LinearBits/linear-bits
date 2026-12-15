import type { ReactNode } from 'react';
import { BookPagesFrame } from '@/surfaces/learning/book';
import type { IndexedLessonBlock } from './lessonPagePartition';

type LessonBookPagesProps = {
  titleId: string;
  leftId: string;
  rightId: string;
  leftLabel: string;
  rightLabel: string;
  left: IndexedLessonBlock[];
  right: IndexedLessonBlock[];
  renderBlock: (entry: IndexedLessonBlock) => ReactNode;
};

/** Facing left/right leaves for compact book lessons. */
export function LessonBookPages({
  titleId,
  leftId,
  rightId,
  leftLabel,
  rightLabel,
  left,
  right,
  renderBlock,
}: LessonBookPagesProps) {
  return (
    <BookPagesFrame
      as="article"
      className="lesson-article lesson-article--pages"
      ariaLabelledBy={titleId}
      leftClassName="lesson-page lesson-page--left"
      rightClassName="lesson-page lesson-page--right"
      leftId={leftId}
      rightId={rightId}
      leftLabel={leftLabel}
      rightLabel={rightLabel}
      left={<div className="lesson-article__blocks">{left.map(renderBlock)}</div>}
      right={<div className="lesson-article__blocks">{right.map(renderBlock)}</div>}
    />
  );
}
