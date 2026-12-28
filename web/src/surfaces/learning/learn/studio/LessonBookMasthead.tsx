import { CheckCircle2Icon, CircleIcon, Clock3Icon } from 'lucide-react';
import {
  DataStructureCabinGalleryButtonSlot,
  ProblemMemoryRoomButtonSlot,
} from '@/components/shared/surfaceSlots';
import { hasMemoryRoomSpecIdentity } from '@/content/memoryRoomSpecIdentities';
import { MicroCodingLogoMark } from '@/content/microCodingLogos';
import { canonicalItemId } from '@/lib/content/itemAliases';
import { dataStructureMemorySceneIdForLesson } from '@/lib/memory/dataStructureLessonMemoryScenes';
import { cn } from '@/lib/utils/cn';
import { BookAppearancePopover, BookMastheadFrame } from '@/surfaces/learning/book';
import { OpenDojoButton } from '@/surfaces/learning/dojo/ui/OpenDojoButton';
import { ProblemPager } from '@/surfaces/learning/learn/studio/chrome/ProblemPager';
import { StudioItemCrumb } from './StudioItemCrumb';
import { LESSON_TYPE_ALONG_PENDING_LABEL } from './LessonClassicView';
import { LessonMark } from '@/surfaces/learning/learn/marks/LessonMark';
import { OrbitButton } from '@/surfaces/learning/learn/orbit/OrbitButton';
import { ExtensionStudioActions } from '@/shell/extensions';

type LessonPosition = {
  current: number;
  total: number;
};

type LessonBookMastheadProps = {
  itemId: string;
  titleId: string;
  title: string;
  summary?: string;
  topicTitle?: string;
  microLanguage?: string;
  minutes?: number;
  position?: LessonPosition;
  isMicroCodingLesson: boolean;
  done: boolean;
  /** Marked read, but not complete until a snippet is typed along. */
  typeAlongPending?: boolean;
  onToggleComplete: () => void;
};

/** Compact two-leaf masthead aligned to the open-book gutter. */
export function LessonBookMasthead({
  itemId,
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
}: LessonBookMastheadProps) {
  const memorySceneId = dataStructureMemorySceneIdForLesson(itemId);
  const hasAuthoredMemoryRoom =
    Boolean(itemId) && hasMemoryRoomSpecIdentity(canonicalItemId(itemId), itemId);
  const progress = position
    ? Math.min(100, Math.max(0, (position.current / position.total) * 100))
    : 0;
  const positionLabel = position ? `Lesson ${position.current} of ${position.total}` : null;

  return (
    <BookMastheadFrame
      className="lesson-topbar lesson-topbar--book-masthead"
      innerClassName="lesson-topbar__inner lesson-topbar__inner--book"
      leftClassName="lesson-book-masthead__leaf lesson-book-masthead__leaf--left"
      centerClassName="lesson-book-masthead__binding"
      rightClassName="lesson-book-masthead__leaf lesson-book-masthead__leaf--right"
      left={
        <>
          {isMicroCodingLesson ? (
            <div className="lesson-book-masthead__eyebrow">
              <MicroCodingLogoMark language={microLanguage} className="h-5 w-5" />
              <span>Micro Coding</span>
              {microLanguage ? (
                <span className="lesson-book-masthead__language">{microLanguage}</span>
              ) : null}
              {topicTitle ? (
                <span className="lesson-book-masthead__topic">{topicTitle}</span>
              ) : null}
            </div>
          ) : (
            <StudioItemCrumb itemId={itemId} />
          )}
          <div className="lesson-book-masthead__title-lockup">
            <LessonMark className="lesson-book-masthead__mark" />
            <h1 id={titleId} className="lesson-book-masthead__title">
              {title}
            </h1>
          </div>
        </>
      }
      center={
        <ProblemPager
          className="studio-command__pager--compact lesson-book-masthead__pager"
          problemTitle={title}
        />
      }
      right={
        <>
          <div className="lesson-book-masthead__folio">
            <div className="lesson-book-masthead__folio-meta">
              {position ? (
                <p
                  className="lesson-book-masthead__position"
                  aria-label={positionLabel ?? undefined}
                >
                  <span className="lesson-book-masthead__position-kicker">Lesson</span>
                  <span className="lesson-book-masthead__position-index">
                    <span className="lesson-book-masthead__position-current">
                      {position.current}
                    </span>
                    <span className="lesson-book-masthead__position-sep" aria-hidden="true">
                      /
                    </span>
                    <span className="lesson-book-masthead__position-total">{position.total}</span>
                  </span>
                </p>
              ) : null}
              {minutes ? (
                <span className="lesson-book-masthead__runtime">
                  <Clock3Icon aria-hidden="true" />
                  <span>{minutes} min</span>
                </span>
              ) : null}
            </div>
            <div className="lesson-book-masthead__actions">
              {hasAuthoredMemoryRoom ? (
                <ProblemMemoryRoomButtonSlot
                  itemId={itemId}
                  label={title}
                  className="lesson-book-masthead__scene shrink-0"
                />
              ) : null}
              {memorySceneId ? (
                <DataStructureCabinGalleryButtonSlot variant="lesson" sceneId={memorySceneId} />
              ) : null}
              <OpenDojoButton patternId={itemId} className="lesson-book-masthead__dojo shrink-0" />
              <ExtensionStudioActions surface="lesson" />
              <OrbitButton
                entityType="item"
                entityId={itemId}
                title={title}
                className="lesson-book-masthead__orbit shrink-0"
              />
              <BookAppearancePopover className="lesson-book-masthead__appearance" />
              <button
                tabIndex={0}
                type="button"
                onClick={onToggleComplete}
                aria-pressed={done || typeAlongPending}
                className={cn(
                  'lesson-book-masthead__complete',
                  'lesson-topbar__complete',
                  done && 'lesson-topbar__complete--done',
                )}
              >
                {done ? <CheckCircle2Icon aria-hidden="true" /> : <CircleIcon aria-hidden="true" />}
                <span>{typeAlongPending ? LESSON_TYPE_ALONG_PENDING_LABEL : 'Read'}</span>
              </button>
            </div>
          </div>
          {summary ? <p className="lesson-book-masthead__summary">{summary}</p> : null}
          {position ? (
            <div
              className="lesson-book-masthead__progress"
              role="progressbar"
              aria-label={`${microLanguage ?? 'Course'} course position`}
              aria-valuemin={1}
              aria-valuemax={position.total}
              aria-valuenow={position.current}
              aria-valuetext={`Lesson ${position.current} of ${position.total} in course`}
            >
              <span style={{ width: `${progress}%` }} />
            </div>
          ) : null}
        </>
      }
    />
  );
}
