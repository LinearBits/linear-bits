import type { ReactNode } from 'react';
import { CheckCircle2Icon, ChevronRightIcon, CircleIcon } from 'lucide-react';
import { DataStructureCabinGalleryButtonSlot } from '@/components/shared/surfaceSlots';
import { MicroCodingLogoMark } from '@/content/microCodingLogos';
import { chromeText } from '@/shell/chromeUi';
import { dataStructureMemorySceneIdForLesson } from '@/lib/memory/dataStructureLessonMemoryScenes';
import { cn } from '@/lib/utils/cn';
import { LessonMark } from '@/surfaces/learning/learn/marks/LessonMark';

/** A reading marked read whose code snippet still needs its type-along pass. */
export const LESSON_TYPE_ALONG_PENDING_LABEL = 'Read · type along a snippet to finish';

type LessonClassicCourse = {
  id: string;
  title: string;
};

type LessonClassicViewProps = {
  itemId: string;
  titleId: string;
  title: string;
  summary?: string;
  topicTitle?: string;
  isMicroCodingLesson: boolean;
  microLanguage?: string;
  done: boolean;
  /** Marked read, but not complete until a snippet is typed along. */
  typeAlongPending?: boolean;
  onToggleComplete: () => void;
  backToBrowse: () => void;
  course?: LessonClassicCourse;
  enterCourseMap: (courseId: string) => void;
  articleBlocks: ReactNode;
  guide: ReactNode;
};

/** Classic breadcrumb topbar + article + guide. */
export function LessonClassicView({
  itemId,
  titleId,
  title,
  summary,
  topicTitle,
  isMicroCodingLesson,
  microLanguage,
  done,
  typeAlongPending = false,
  onToggleComplete,
  backToBrowse,
  course,
  enterCourseMap,
  articleBlocks,
  guide,
}: LessonClassicViewProps) {
  const memorySceneId = dataStructureMemorySceneIdForLesson(itemId);

  return (
    <>
      <header className="lesson-topbar">
        <div className="lesson-topbar__inner">
          <nav className="lesson-breadcrumb" aria-label="Breadcrumb">
            <ol className="lesson-breadcrumb__list">
              <li className="lesson-breadcrumb__item">
                <button
                  tabIndex={0}
                  type="button"
                  onClick={backToBrowse}
                  className="lesson-breadcrumb__link"
                >
                  Library
                </button>
              </li>
              {course ? (
                <li className="lesson-breadcrumb__item">
                  <ChevronRightIcon aria-hidden="true" />
                  <button
                    tabIndex={0}
                    type="button"
                    onClick={() => enterCourseMap(course.id)}
                    className="lesson-breadcrumb__link"
                  >
                    {course.title}
                  </button>
                </li>
              ) : null}
              {topicTitle ? (
                <li className="lesson-breadcrumb__item">
                  <ChevronRightIcon aria-hidden="true" />
                  <span className="lesson-breadcrumb__current" aria-current="page">
                    {topicTitle}
                  </span>
                </li>
              ) : null}
            </ol>
          </nav>
          <div className="lesson-topbar__actions">
            {memorySceneId ? (
              <DataStructureCabinGalleryButtonSlot variant="lesson" sceneId={memorySceneId} />
            ) : null}
            <button
              tabIndex={0}
              type="button"
              onClick={onToggleComplete}
              aria-pressed={done || typeAlongPending}
              className={cn(
                'lesson-topbar__complete',
                chromeText.sm,
                done && 'lesson-topbar__complete--done',
              )}
            >
              {done ? <CheckCircle2Icon aria-hidden="true" /> : <CircleIcon aria-hidden="true" />}
              <span>
                {done
                  ? 'Lesson complete'
                  : typeAlongPending
                    ? LESSON_TYPE_ALONG_PENDING_LABEL
                    : 'Mark as read'}
              </span>
            </button>
          </div>
        </div>
      </header>

      <div className="ws-scroll lesson-surface__scroll">
        <div className="lesson-layout">
          <article className="lesson-article" aria-labelledby={titleId}>
            <header className="lesson-hero">
              {isMicroCodingLesson ? (
                <div className="lesson-hero__eyebrow">
                  <MicroCodingLogoMark language={microLanguage} className="h-5 w-5" />
                  <span>Micro Coding</span>
                  {microLanguage ? <span>{microLanguage}</span> : null}
                  {topicTitle ? <span>{topicTitle}</span> : null}
                </div>
              ) : null}
              <div className="lesson-hero__title-lockup">
                <LessonMark className="lesson-hero__mark" />
                <h1 id={titleId}>{title}</h1>
              </div>
              {summary ? <p>{summary}</p> : null}
            </header>

            <div className="lesson-article__blocks">{articleBlocks}</div>
          </article>

          {guide}
        </div>
      </div>
    </>
  );
}
