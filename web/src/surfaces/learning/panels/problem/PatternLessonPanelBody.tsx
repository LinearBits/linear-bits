import { Suspense, lazy, useContext } from 'react';
import {
  ArrowLeftIcon,
  BrainIcon,
  CheckIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  Clock3Icon,
  Code2Icon,
  CopyIcon,
} from 'lucide-react';
import { Tooltip } from '@linearbits/design/components';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { requestStudioStage } from '@/surfaces/learning/learn/studio/studioStageNav';
import {
  allPatternLessons,
  getPatternLesson,
  normalizePatternLessonId,
} from '@/content/patternLessons';
import { useCopyFeedback } from '@/hooks/useCopyFeedback';
import { cn } from '@/lib/utils/cn';
import {
  CanvasStaticContext,
  EmptyState,
  useCanvasActionsOptional,
} from '@/surfaces/collaboration/canvas';
import { useProgrammingLanguage } from '@/store/user-prefs';
import { preferredVariantIndex } from '@/domain/learn/codeVariants';
import { LessonMark } from '@/surfaces/learning/learn/marks/LessonMark';
import { OpenDojoButton } from '@/surfaces/learning/dojo/ui/OpenDojoButton';
import { PatternMemorySceneButton } from '@/surfaces/learning/learn/studio/notebook/pattern-memory/PatternMemorySceneDialog';

const TypeAlongSnippet = lazy(() =>
  import('@/surfaces/learning/learn/studio/components/typealong/TypeAlongSnippet').then(
    (module) => ({
      default: module.TypeAlongSnippet,
    }),
  ),
);

function CloseLessonButton({ className }: { className?: string }) {
  const actions = useCanvasActionsOptional();
  return (
    <button
      tabIndex={0}
      type="button"
      className={cn('pattern-guide__back nodrag', className)}
      onClick={() => actions?.openPatternLesson?.(null)}
    >
      <ArrowLeftIcon aria-hidden />
      Back to problem
    </button>
  );
}

function PatternLessonMissing({ requested, embedded }: { requested: string; embedded?: boolean }) {
  return (
    <div className="pattern-guide pattern-guide--missing nowheel ws-scroll nodrag">
      {embedded ? null : <CloseLessonButton />}
      <EmptyState
        title="Pattern lesson not found"
        hint={`No lesson package is registered for "${requested}". Return to the problem and choose a supported pattern.`}
        icon={<BrainIcon className="h-5 w-5" />}
      />
    </div>
  );
}

function PatternPager({
  lessonId,
  onPatternChange,
}: {
  lessonId: string;
  onPatternChange?: (patternId: string) => void;
}) {
  const actions = useCanvasActionsOptional();
  const lessons = allPatternLessons();
  const index = lessons.findIndex((lesson) => lesson.id === lessonId);
  const previous = index > 0 ? lessons[index - 1] : undefined;
  const next = index >= 0 && index < lessons.length - 1 ? lessons[index + 1] : undefined;
  const selectPattern = (patternId: string) => {
    if (onPatternChange) {
      onPatternChange(patternId);
      return;
    }
    actions?.openPatternLesson?.(patternId);
  };
  const canNavigate = !!onPatternChange || !!actions?.openPatternLesson;

  return (
    <div className="pattern-guide__pager" aria-label="Pattern library navigation">
      <span className="pattern-guide__pager-count">
        <strong>{index >= 0 ? index + 1 : 1}</strong>
        <span>/</span>
        <span>{lessons.length}</span>
      </span>
      <span className="pattern-guide__pager-actions">
        <Tooltip label={previous ? `Previous pattern: ${previous.title}` : 'No previous pattern'}>
          <button
            tabIndex={!previous || !canNavigate ? -1 : 0}
            type="button"
            aria-label={previous ? `Previous pattern: ${previous.title}` : 'No previous pattern'}
            disabled={!previous || !canNavigate}
            onClick={() => previous && selectPattern(previous.id)}
          >
            <ChevronLeftIcon aria-hidden />
          </button>
        </Tooltip>
        <Tooltip label={next ? `Next pattern: ${next.title}` : 'No next pattern'}>
          <button
            tabIndex={!next || !canNavigate ? -1 : 0}
            type="button"
            aria-label={next ? `Next pattern: ${next.title}` : 'No next pattern'}
            disabled={!next || !canNavigate}
            onClick={() => next && selectPattern(next.id)}
          >
            <ChevronRightIcon aria-hidden />
          </button>
        </Tooltip>
      </span>
    </div>
  );
}

export function PatternLessonPanelBody({
  patternId,
  embedded = false,
  onPatternChange,
  variant = 'full',
}: {
  /** Override the canvas-selected lesson (used when embedded in the design board). */
  patternId?: string | null;
  /** Hide the "Back to problem" chrome when the design-board tabs own navigation. */
  embedded?: boolean;
  /** Prefer local selection (embedded tab) over replacing the workspace. */
  onPatternChange?: (patternId: string) => void;
  /** Inline: condensed lesson in the Pattern chip popover. Full: design board / panel. */
  variant?: 'full' | 'inline';
} = {}) {
  const runtime = useAppRuntime();
  // Optional: panel router mounts this without a patternId prop and relies on canvas selection.
  const selectedFromCanvas = useContext(CanvasStaticContext)?.selectedPatternLessonId ?? null;
  // Optional too: canvas hosts mount this outside <WorkspaceProvider>.
  const requestedPattern = patternId ?? selectedFromCanvas ?? '';
  const lesson = getPatternLesson(normalizePatternLessonId(requestedPattern));
  const { copied, copy } = useCopyFeedback();
  const [programmingLanguage] = useProgrammingLanguage();
  const inline = variant === 'inline';

  if (!lesson) {
    return (
      <PatternLessonMissing
        requested={requestedPattern.trim() || 'this pattern'}
        embedded={embedded || inline}
      />
    );
  }

  const design = lesson.designs[0];
  const implementation =
    lesson.implementations[preferredVariantIndex(lesson.implementations, programmingLanguage)];
  return (
    <div
      key={lesson.id}
      className={cn(
        'pattern-guide pattern-focus nowheel ws-scroll nodrag',
        inline && 'pattern-focus--inline',
      )}
      data-pattern-id={lesson.id}
      data-variant={variant}
    >
      {inline ? null : (
        <header className="pattern-focus__toolbar">
          <div className="pattern-focus__identity">
            <span>Pattern</span>
            <h2>
              <LessonMark className="pattern-focus__lesson-mark" />
              {lesson.title}
            </h2>
          </div>
          <div className="pattern-focus__actions">
            <PatternPager lessonId={lesson.id} {...(onPatternChange ? { onPatternChange } : {})} />
            <PatternMemorySceneButton lessonId={lesson.id} className="pattern-focus__memory" />
            <OpenDojoButton patternId={lesson.id} className="pattern-focus__dojo" />
            {embedded ? null : <CloseLessonButton />}
          </div>
        </header>
      )}

      <div className="pattern-focus__canvas">
        <section
          className="pattern-focus__summary"
          aria-labelledby={`pattern-${lesson.id}-summary`}
        >
          {inline ? (
            <header className="pattern-focus__summary-head">
              <h3 id={`pattern-${lesson.id}-summary`}>
                <LessonMark className="pattern-focus__lesson-mark" />
                {lesson.title}
              </h3>
              <PatternMemorySceneButton lessonId={lesson.id} className="pattern-focus__memory" />
            </header>
          ) : (
            <header>
              <span className="pattern-focus__section-icon" aria-hidden>
                <BrainIcon />
              </span>
              <div>
                <span>At a glance</span>
                <h3 id={`pattern-${lesson.id}-summary`}>{design?.title ?? 'How it works'}</h3>
              </div>
            </header>
          )}

          <p className="pattern-focus__one-line">{lesson.oneLine}</p>

          <dl className="pattern-focus__facts">
            <div>
              <dt>
                <Clock3Icon aria-hidden />
                Cost
              </dt>
              <dd>{lesson.complexity}</dd>
            </div>
            <div>
              <dt>Use when</dt>
              <dd>{lesson.whenToUse}</dd>
            </div>
          </dl>
        </section>

        <section className="pattern-focus__code" aria-labelledby={`pattern-${lesson.id}-code`}>
          <header>
            {inline ? null : (
              <span className="pattern-focus__section-icon" aria-hidden>
                <Code2Icon />
              </span>
            )}
            <div>
              {inline ? null : <span>Sample code</span>}
              <h3 id={`pattern-${lesson.id}-code`}>{implementation?.title ?? 'Implementation'}</h3>
            </div>
            {implementation ? (
              <button
                tabIndex={0}
                type="button"
                className="pattern-focus__copy"
                aria-label={copied ? 'Code copied' : `Copy ${lesson.title} sample code`}
                onClick={() => void copy(implementation.code)}
              >
                {copied ? <CheckIcon aria-hidden /> : <CopyIcon aria-hidden />}
                {copied ? 'Copied' : 'Copy'}
              </button>
            ) : null}
          </header>

          {inline ? (
            <p className="pattern-focus__sample-context">
              This sample illustrates the pattern. Use the problem’s reference solution for its
              exact input and output.
            </p>
          ) : null}

          {implementation ? (
            <div className="pattern-focus__code-frame" data-language={implementation.lang}>
              <Suspense
                fallback={
                  <div
                    className="min-h-32 animate-pulse rounded-lg border border-edge bg-panel2/40"
                    aria-hidden="true"
                  />
                }
              >
                <TypeAlongSnippet
                  code={implementation.code}
                  lang={implementation.lang}
                  itemId={`pattern-${lesson.id}`}
                  curriculumItemId={lesson.id}
                  {...(!inline ? { onOpenRunPage: () => requestStudioStage(runtime, 'run') } : {})}
                />
              </Suspense>
            </div>
          ) : (
            <p className="pattern-focus__empty">No sample implementation is registered.</p>
          )}
        </section>
      </div>
    </div>
  );
}
