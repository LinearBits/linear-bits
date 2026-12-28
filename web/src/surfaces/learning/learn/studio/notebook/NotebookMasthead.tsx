import { lazy, Suspense } from 'react';
import { CheckCircle2Icon, CircleIcon, Clock3Icon } from 'lucide-react';
import { DataStructureCabinGalleryButtonSlot } from '@/components/shared/surfaceSlots';
import { MicroCodingLogoMark } from '@/content/microCodingLogos';
import { dataStructureMemorySceneIdForLesson } from '@/lib/memory/dataStructureLessonMemoryScenes';
import { cn } from '@/lib/utils/cn';
import { BookAppearancePopover, BookMastheadFrame } from '@/surfaces/learning/book';
import { ProblemPager } from '@/surfaces/learning/learn/studio/chrome/ProblemPager';
import { LESSON_TYPE_ALONG_PENDING_LABEL } from '../LessonClassicView';
import type { NotebookQuizQuestion } from './notebookLessonContent';
import { NotebookQuizChip } from './NotebookQuizChip';
import { SketchUnderline } from './NotebookScene';
import type { LessonBookExtras } from './lessonBookExtras';
import { LessonStudyRow } from './lesson-book/LessonStudyRow';
import { LessonEncyclopediaChips } from '../LessonEncyclopediaChips';
import { LessonMark } from '@/surfaces/learning/learn/marks/LessonMark';
import { OrbitButton } from '@/surfaces/learning/learn/orbit/OrbitButton';

const LazyPatternMemorySceneButton = lazy(() =>
  import('./pattern-memory/PatternMemorySceneDialog').then((module) => ({
    default: module.PatternMemorySceneButton,
  })),
);

type NotebookMastheadProps = {
  titleId: string;
  title: string;
  summary?: string;
  topicTitle?: string;
  microLanguage?: string;
  /** Course-family eyebrow text; defaults to the Micro Coding brand. */
  eyebrowLabel?: string;
  minutes?: number;
  position?: { current: number; total: number };
  done: boolean;
  /** Marked read, but not complete until a snippet is typed along. */
  typeAlongPending?: boolean;
  onToggleComplete: () => void;
  /** Lesson id the quiz result is saved under. */
  lessonId?: string;
  /** "Check your knowledge" questions for this lesson; omitted = no quiz chip. */
  quiz?: NotebookQuizQuestion[];
  /** Animate, Games, Similar and Doodles for the study row. */
  extras?: LessonBookExtras;
  /** Lesson tags: a Games fallback when the lesson names no Dojo game. */
  tags?: readonly string[];
};

const NO_EXTRAS: LessonBookExtras = {};

/** Chapter-header masthead: hand-lettered title, squiggle underline, the
    problem book's study row, and a big pencil-circled LESSON number badge. */
export function NotebookMasthead({
  titleId,
  title,
  summary,
  topicTitle,
  microLanguage,
  eyebrowLabel = 'Micro Coding',
  minutes,
  position,
  done,
  typeAlongPending = false,
  onToggleComplete,
  lessonId,
  quiz,
  extras = NO_EXTRAS,
  tags,
}: NotebookMastheadProps) {
  const dataStructureSceneId = lessonId ? dataStructureMemorySceneIdForLesson(lessonId) : null;
  const lessonFamilyMemoryScene = lessonId?.startsWith('pattern-') ? (
    <Suspense fallback={null}>
      <LazyPatternMemorySceneButton lessonId={lessonId} />
    </Suspense>
  ) : dataStructureSceneId ? (
    <DataStructureCabinGalleryButtonSlot variant="lesson" sceneId={dataStructureSceneId} />
  ) : undefined;

  return (
    <BookMastheadFrame
      className="lesson-topbar lesson-topbar--book-masthead nb-masthead"
      innerClassName="lesson-topbar__inner lesson-topbar__inner--book"
      leftClassName="lesson-book-masthead__leaf lesson-book-masthead__leaf--left"
      centerClassName="nb-masthead__binding lesson-book-masthead__binding"
      rightClassName="lesson-book-masthead__leaf lesson-book-masthead__leaf--right"
      left={
        <>
          <div className="nb-masthead__eyebrow">
            <span className="nb-masthead__tab nb-chip nb-chip--tab nb-chip--sketch">
              <MicroCodingLogoMark language={microLanguage} className="nb-masthead__tab-mark" />
              <span>{eyebrowLabel}</span>
            </span>
            {microLanguage ? (
              <span className="nb-masthead__language nb-chip nb-chip--green">{microLanguage}</span>
            ) : null}
            {topicTitle ? (
              <span className="nb-masthead__topic nb-chip nb-chip--pink">{topicTitle}</span>
            ) : null}
          </div>
          <div className="nb-masthead__title-row">
            <LessonMark className="nb-masthead__mark" />
            <h1 id={titleId} className="nb-masthead__title">
              {title}
            </h1>
          </div>
          <SketchUnderline tone="orange" />
          {lessonId ? (
            <LessonStudyRow
              lessonId={lessonId}
              title={title}
              extras={extras}
              {...(tags ? { tags } : {})}
              {...(lessonFamilyMemoryScene ? { extra: lessonFamilyMemoryScene } : {})}
            />
          ) : null}
          {lessonId ? <LessonEncyclopediaChips lessonId={lessonId} className="mt-1.5" /> : null}
        </>
      }
      center={
        <ProblemPager
          className="studio-command__pager--compact nb-masthead__pager"
          problemTitle={title}
        />
      }
      right={
        <>
          <div className="nb-masthead__folio">
            {position ? (
              <p
                className="nb-masthead__badge nb-chip nb-chip--blue nb-chip--index nb-chip--sketch"
                aria-label={`Lesson ${position.current} of ${position.total}`}
              >
                <span className="nb-masthead__badge-kicker">Lesson</span>
                <span className="nb-masthead__badge-number">{position.current}</span>
                <span className="nb-masthead__badge-total">of {position.total}</span>
              </p>
            ) : null}
            <div className="nb-masthead__meta">
              <OrbitButton
                entityType="item"
                entityId={lessonId ?? ''}
                title={title}
                className="lesson-book-masthead__orbit shrink-0"
              />
              <BookAppearancePopover className="lesson-book-masthead__appearance nb-chip nb-chip--purple nb-chip--button" />
              <button
                tabIndex={0}
                type="button"
                onClick={onToggleComplete}
                aria-pressed={done || typeAlongPending}
                className={cn(
                  'lesson-book-masthead__complete',
                  'lesson-topbar__complete',
                  'nb-chip nb-chip--green nb-chip--button',
                  done && 'lesson-topbar__complete--done nb-chip--on',
                )}
              >
                {done ? <CheckCircle2Icon aria-hidden="true" /> : <CircleIcon aria-hidden="true" />}
                <span>{typeAlongPending ? LESSON_TYPE_ALONG_PENDING_LABEL : 'Read'}</span>
              </button>
            </div>
            {minutes || (quiz && quiz.length > 0 && lessonId) ? (
              <div className="nb-masthead__signals">
                {minutes ? (
                  <span className="nb-masthead__runtime nb-chip nb-chip--orange">
                    <Clock3Icon aria-hidden="true" />
                    {minutes} min
                  </span>
                ) : null}
                {quiz && quiz.length > 0 && lessonId ? (
                  <NotebookQuizChip lessonId={lessonId} lessonTitle={title} quiz={quiz} />
                ) : null}
              </div>
            ) : null}
          </div>
          {summary ? <p className="nb-masthead__summary">{summary}</p> : null}
        </>
      }
    />
  );
}
