import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { ErrorBoundary } from '@/shell/ErrorBoundary';
import { getPatternLesson, normalizePatternLessonId } from '@/content/patternLessons';
import { cn } from '@/lib/utils/cn';
import { stripInlineMarkdown } from '@/lib/utils/stripInlineMarkdown';
import {
  useProblemMetaPopover,
  type PatternRef,
  type ReferenceApproach,
} from './useProblemMetaPopover';

const PatternLessonPanelBody = lazy(() =>
  import('./PatternLessonPanelBody').then((m) => ({ default: m.PatternLessonPanelBody })),
);

export function PatternMetaPopover({
  patterns,
  referenceApproach,
  onPatternClick,
  activePatternId,
}: {
  patterns: readonly PatternRef[];
  referenceApproach?: ReferenceApproach | undefined;
  onPatternClick: ((patternId: string) => void) | null;
  activePatternId: string | null;
}) {
  const {
    panelId,
    triggerWrapRef,
    panelRef,
    pos,
    panelStyle,
    open,
    pinned,
    openNow,
    pin,
    pinAndFocus,
    close,
    scheduleClose,
    onBlur,
    onEscape,
  } = useProblemMetaPopover(true);
  const [previewPatternId, setPreviewPatternId] = useState<string | null>(null);
  const active = activePatternId ? normalizePatternLessonId(activePatternId) : null;
  const insight = stripInlineMarkdown(referenceApproach?.insight?.trim() ?? '') || undefined;
  const steps = stripInlineMarkdown(referenceApproach?.steps?.trim() ?? '') || undefined;
  const hasReferenceContext = Boolean(insight || steps);

  const previewId = useMemo(() => {
    const preferred = previewPatternId || active;
    if (
      preferred &&
      patterns.some((pattern) => normalizePatternLessonId(pattern.id) === preferred) &&
      (hasReferenceContext || getPatternLesson(preferred))
    ) {
      return preferred;
    }
    for (const pattern of patterns) {
      const lessonId = normalizePatternLessonId(pattern.id);
      if (lessonId && getPatternLesson(lessonId)) return lessonId;
    }
    return patterns[0] ? normalizePatternLessonId(patterns[0].id) : null;
  }, [active, hasReferenceContext, patterns, previewPatternId]);

  const previewLesson = previewId ? getPatternLesson(previewId) : null;
  const hasDetails =
    hasReferenceContext ||
    patterns.some((pattern) => getPatternLesson(normalizePatternLessonId(pattern.id)));
  const showPatternPicker = patterns.length > 1;
  const chipLabel =
    patterns.find((pattern) => normalizePatternLessonId(pattern.id) === previewId)?.label ??
    patterns[0]?.label ??
    'Pattern';

  useEffect(() => {
    if (!active) return;
    setPreviewPatternId(active);
    pin();
  }, [active, pin]);

  const chipClassName = cn(
    'problem-learning-meta__chip problem-learning-meta__chip--pattern studio-status-chip inline-flex h-5 max-w-[11rem] items-center overflow-hidden rounded-md border border-border font-mono text-[length:var(--fs-tight)]',
    !hasDetails && 'problem-learning-meta__chip--pattern-static',
    open && hasDetails && 'problem-learning-meta__chip--pattern-open',
    pinned && hasDetails && 'problem-learning-meta__chip--pattern-pinned',
    active && hasDetails && 'problem-learning-meta__chip--pattern-active',
  );
  const chipContent = (
    <>
      <span className="studio-status-chip__label problem-learning-meta__chip-pattern-name bg-muted px-1.5 py-0.5 text-muted-foreground">
        {chipLabel}
      </span>
      {patterns.length > 1 ? (
        <span className="studio-status-chip__value px-1.5 py-0.5 tabular-nums text-ink">
          {patterns.length}
        </span>
      ) : null}
    </>
  );

  return (
    <div
      ref={triggerWrapRef}
      className="problem-learning-meta__pattern-wrap nodrag"
      onMouseEnter={hasDetails ? openNow : undefined}
      onMouseLeave={hasDetails ? scheduleClose : undefined}
      onFocusCapture={hasDetails ? openNow : undefined}
      onBlurCapture={hasDetails ? (event) => onBlur(event.relatedTarget) : undefined}
      onKeyDownCapture={hasDetails ? onEscape : undefined}
    >
      {hasDetails ? (
        <button
          type="button"
          className={chipClassName}
          aria-label={chipLabel}
          aria-expanded={open}
          aria-haspopup="dialog"
          tabIndex={0}
          {...(open ? { 'aria-controls': panelId } : {})}
          onClick={(e) => {
            e.stopPropagation();
            if (pinned && open) {
              close();
              if (active && onPatternClick) onPatternClick(active);
              return;
            }
            pinAndFocus();
          }}
        >
          {chipContent}
        </button>
      ) : (
        <span className={chipClassName} title={chipLabel}>
          {chipContent}
        </span>
      )}
      {open &&
        hasDetails &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={panelRef}
            id={panelId}
            role="dialog"
            tabIndex={-1}
            aria-label={chipLabel}
            style={panelStyle}
            className={cn(
              'problem-learning-meta__popover nodrag nowheel fixed z-[80]',
              (previewLesson || hasReferenceContext) && 'problem-learning-meta__popover--lesson',
              !pos && 'invisible',
              pos && 'problem-learning-meta__popover--visible',
            )}
            onMouseEnter={openNow}
            onMouseLeave={scheduleClose}
            onPointerDownCapture={pin}
            onKeyDownCapture={onEscape}
          >
            {showPatternPicker ? (
              <div className="problem-learning-meta__popover-patterns">
                {patterns.map((pattern, idx) => {
                  const lessonId = normalizePatternLessonId(pattern.id);
                  const hasLesson = !!getPatternLesson(lessonId);
                  const patternHasDetails = hasLesson || hasReferenceContext;
                  const selected = previewId === lessonId;
                  return (
                    <button
                      tabIndex={!patternHasDetails ? -1 : 0}
                      key={`${pattern.id}-${idx}`}
                      type="button"
                      className={cn(
                        'problem-learning-meta__pattern-chip',
                        !patternHasDetails && 'problem-learning-meta__pattern-chip--static',
                        selected && 'problem-learning-meta__pattern-chip--active',
                      )}
                      onClick={
                        patternHasDetails
                          ? (e) => {
                              e.stopPropagation();
                              setPreviewPatternId(lessonId);
                              if (hasLesson) onPatternClick?.(pattern.id);
                            }
                          : undefined
                      }
                      disabled={!patternHasDetails}
                      aria-description={
                        patternHasDetails ? `Show ${pattern.label} approach` : undefined
                      }
                    >
                      {pattern.label}
                    </button>
                  );
                })}
              </div>
            ) : null}
            {hasReferenceContext ? (
              <div className="problem-learning-meta__reference-approach">
                <span className="problem-learning-meta__reference-approach-label">
                  Reference approach
                </span>
                {insight ? <p>{insight}</p> : null}
                {steps && steps !== insight ? <p>{steps}</p> : null}
              </div>
            ) : null}
            {previewLesson && previewId ? (
              <div className="problem-learning-meta__popover-lesson">
                <ErrorBoundary label="pattern-lesson-preview" fallback={null}>
                  <Suspense fallback={null}>
                    <PatternLessonPanelBody patternId={previewId} variant="inline" />
                  </Suspense>
                </ErrorBoundary>
              </div>
            ) : !hasReferenceContext && !showPatternPicker ? (
              <div className="problem-learning-meta__popover-patterns">
                {patterns.map((pattern, idx) => (
                  <span
                    key={`${pattern.id}-${idx}`}
                    className="problem-learning-meta__pattern-chip problem-learning-meta__pattern-chip--static"
                  >
                    {pattern.label}
                  </span>
                ))}
              </div>
            ) : null}
          </div>,
          document.body,
        )}
    </div>
  );
}
