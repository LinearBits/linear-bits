import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from 'react';
import { createPortal } from 'react-dom';
import { ErrorBoundary } from '@/shell/ErrorBoundary';
import { ALL_PATTERN_CARDS, patternsForTags } from '@/content/patterns';
import { getPatternLesson, normalizePatternLessonId } from '@/content/patternLessons';
import { getTag } from '@/content/tags';
import { difficultyPopoverLines } from '@/content/difficultyMeta';
import { useAnchoredPopover } from '@/lib/hooks/useAnchoredPopover';
import {
  complexityGrowthSeries,
  complexityPopoverLines,
  type ComplexityKind,
} from '@/lib/quiz/complexityMeta';
import { cn } from '@/lib/utils/cn';
import { codeVariantApproachLabel, type CodeVariant } from '@/domain/learn/codeVariants';
import { MethodGuideContent } from './MethodGuideContent';
// Deep import on purpose: `difficultyTone` is a pure lookup that the
// `@/surfaces/collaboration/canvas` barrel only re-exports, so importing it from there pulled
// xyflow, yjs and the collab transport into every problem masthead's chunk.
import { difficultyTone } from '@linearbits/design/ui/tone';
import { studioChrome } from '@/shell/studioChrome';
import { ComplexityGrowthChart } from './ComplexityGrowthChart';
import { DifficultyLadderChart } from './DifficultyLadderChart';
import { useSelectedAlternativeVariant } from './useSelectedAlternativeVariant';
import './ProblemLearningMetaMobile.css';
import { stripInlineMarkdown } from '@/lib/utils/stripInlineMarkdown';
// Lazy on purpose. This body is the only thing in the eagerly-loaded workspace
// route graph that reaches CodeMirror, the generated runner-variant table,
// xyflow and the collab transport — ~1.9 MiB of precache for a popover most
// visits never open. It renders only after a pattern chip is hovered/clicked,
// so the import is kicked off by that same interaction.
const PatternLessonPanelBody = lazy(() =>
  import('./PatternLessonPanelBody').then((m) => ({ default: m.PatternLessonPanelBody })),
);

export interface PatternRef {
  id: string;
  label: string;
}

interface ReferenceApproach {
  insight?: string | undefined;
  steps?: string | undefined;
}

const HOVER_CLOSE_MS = 160;

function useProblemMetaPopover(preservePinnedOnOutside = false) {
  const panelId = useId();
  const triggerWrapRef = useRef<HTMLDivElement>(null);
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const restoringFocusRef = useRef(false);
  const focusPanelOnOpenRef = useRef(false);
  const [open, setOpen] = useState(false);
  const [pinned, setPinned] = useState(false);

  const clearCloseTimer = useCallback(() => {
    if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    closeTimerRef.current = null;
  }, []);
  const close = useCallback(() => {
    clearCloseTimer();
    focusPanelOnOpenRef.current = false;
    setPinned(false);
    setOpen(false);
  }, [clearCloseTimer]);
  const openNow = useCallback(() => {
    if (restoringFocusRef.current) return;
    clearCloseTimer();
    setOpen(true);
  }, [clearCloseTimer]);
  const pin = useCallback(() => {
    clearCloseTimer();
    setPinned(true);
    setOpen(true);
  }, [clearCloseTimer]);
  const pinAndFocus = useCallback(() => {
    focusPanelOnOpenRef.current = true;
    pin();
  }, [pin]);
  const scheduleClose = useCallback(() => {
    if (pinned) return;
    clearCloseTimer();
    closeTimerRef.current = setTimeout(() => setOpen(false), HOVER_CLOSE_MS);
  }, [clearCloseTimer, pinned]);
  const { panelRef, pos, panelStyle } = useAnchoredPopover({
    open,
    onClose: () => {
      if (!preservePinnedOnOutside || !pinned) close();
    },
    align: 'left',
    anchorRef: triggerWrapRef,
    gap: 6,
  });
  useLayoutEffect(() => {
    if (!open || !pinned || !pos || !focusPanelOnOpenRef.current) return;
    const panel = panelRef.current;
    if (!panel) return;
    focusPanelOnOpenRef.current = false;
    panel.focus({ preventScroll: true });
  }, [open, pinned, pos, panelRef]);
  const onBlur = useCallback(
    (next: EventTarget | null) => {
      if (next instanceof Node && triggerWrapRef.current?.contains(next)) return;
      if (next instanceof Node && panelRef.current?.contains(next)) return;
      scheduleClose();
    },
    [panelRef, scheduleClose],
  );
  const onEscape = useCallback(
    (event: KeyboardEvent<HTMLElement>) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopPropagation();
      close();
      const trigger = triggerWrapRef.current?.querySelector('button');
      if (trigger && document.activeElement !== trigger) {
        restoringFocusRef.current = true;
        trigger.focus({ preventScroll: true });
        restoringFocusRef.current = false;
      }
    },
    [close],
  );

  useEffect(() => () => clearCloseTimer(), [clearCloseTimer]);

  return {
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
  };
}

const PATTERN_ID_BY_SLUG = Object.freeze(
  new Map(
    ALL_PATTERN_CARDS.flatMap((pattern) => {
      const slug = pattern.id.trim().toLowerCase();
      const titleSlug = pattern.title.trim().toLowerCase().replace(/\s+/g, '-');
      return [
        [slug, pattern.id],
        [titleSlug, pattern.id],
        [normalizePatternSlug(pattern.title), pattern.id],
      ];
    }),
  ),
);

const PATTERN_ALIAS_BY_SLUG: Readonly<Record<string, string>> = {
  'opposing-two-pointers': 'two-pointers',
};

function normalizePatternSlug(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+/, '')
    .replace(/-+$/, '');
}

function resolvePatternId(raw: string | undefined, fallbackLabel: string | undefined): string {
  const candidate = raw?.trim() || fallbackLabel?.trim();
  if (!candidate) return '';
  const slug = normalizePatternSlug(candidate);
  return PATTERN_ID_BY_SLUG.get(slug) ?? PATTERN_ALIAS_BY_SLUG[slug] ?? candidate;
}

function dedupePatternRefs(raw: PatternRef[]): PatternRef[] {
  const seen = new Set<string>();
  return raw.filter((entry) => {
    const key = normalizePatternLessonId(entry.id) || normalizePatternSlug(entry.label);
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/** Pattern refs for a catalog item — tag cards plus brief/inferred fallback. */
export function patternRefsForItem(
  item: { tags: readonly string[] },
  briefPattern?: string | null,
): PatternRef[] {
  const inferredPattern = item.tags.map(getTag).find((tag) => tag.kind === 'pattern')?.label;
  const cards = patternsForTags(item.tags);
  const refs: PatternRef[] = cards.map((pattern) => ({
    id: pattern.id,
    label: pattern.title,
  }));
  // Prefer card titles; only add tag/brief fallback when it resolves to a new id.
  const fallbackPattern = inferredPattern ?? briefPattern ?? undefined;
  if (fallbackPattern) {
    const resolved = resolvePatternId(fallbackPattern, inferredPattern);
    refs.push({
      id: resolved,
      label: fallbackPattern,
    });
  }
  return dedupePatternRefs(refs);
}

const DIFFICULTY_CHIP_TONE = {
  good: 'success',
  warn: 'warning',
  bad: 'destructive',
  accent: 'accent',
  default: 'default',
  muted: 'default',
} as const;

type StatusTone = 'default' | 'success' | 'warning' | 'destructive' | 'accent';

function difficultyChipTone(difficulty: string | undefined): StatusTone {
  const tone = difficultyTone(difficulty);
  return DIFFICULTY_CHIP_TONE[tone] ?? 'default';
}

function PatternMetaPopover({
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
  // Brief text may carry inline markdown (`**Serialize**:`); this popover prints it plain.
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

  // Brain / header action selects a lesson — keep the popover open with it.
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
                      // Name comes from the visible label; the lesson hint must not
                      // replace it (tests target the pattern name).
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
                {/* Hover loads this chunk; a failed load must not take the masthead down. */}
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

function MethodMetaPopover({ variant }: { variant: CodeVariant }) {
  const {
    panelId,
    triggerWrapRef,
    panelRef,
    pos,
    panelStyle,
    open,
    pinned,
    openNow,
    pinAndFocus,
    close,
    scheduleClose,
    onBlur,
    onEscape,
  } = useProblemMetaPopover();
  const label = codeVariantApproachLabel(variant);

  return (
    <div
      ref={triggerWrapRef}
      className="problem-learning-meta__method-wrap nodrag"
      onMouseEnter={openNow}
      onMouseLeave={scheduleClose}
      onFocusCapture={openNow}
      onBlurCapture={(event) => onBlur(event.relatedTarget)}
      onKeyDownCapture={onEscape}
    >
      <button
        type="button"
        className={cn(
          studioChrome.statusChip,
          'problem-learning-meta__chip problem-learning-meta__chip--method',
        )}
        aria-label={`Selected method: ${label}`}
        aria-expanded={open}
        aria-haspopup="dialog"
        tabIndex={0}
        {...(open ? { 'aria-controls': panelId } : {})}
        onClick={() => (pinned ? close() : pinAndFocus())}
      >
        <span className={cn(studioChrome.statusChipLabel, 'problem-learning-meta__chip-key')}>
          Method
        </span>
        <span
          className={cn(studioChrome.statusChipValue, 'problem-learning-meta__chip-pattern-name')}
        >
          {label}
        </span>
      </button>
      {open &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={panelRef}
            id={panelId}
            role="dialog"
            tabIndex={-1}
            aria-label={`${label} method`}
            style={panelStyle}
            className={cn(
              'problem-learning-meta__popover problem-learning-meta__popover--method nodrag nowheel fixed z-[80]',
              !pos && 'invisible',
              pos && 'problem-learning-meta__popover--visible',
            )}
            onMouseEnter={openNow}
            onMouseLeave={scheduleClose}
            onKeyDownCapture={onEscape}
          >
            <MethodGuideContent variant={variant} label={label} />
          </div>,
          document.body,
        )}
    </div>
  );
}

function DifficultyMetaPopover({
  difficulty,
  className,
}: {
  difficulty: string;
  className?: string;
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
    pinAndFocus,
    close,
    scheduleClose,
    onBlur,
    onEscape,
  } = useProblemMetaPopover();
  const tone = difficultyChipTone(difficulty);
  const [lineOne, lineTwo] = useMemo(() => difficultyPopoverLines(difficulty), [difficulty]);

  return (
    <div
      ref={triggerWrapRef}
      className="problem-learning-meta__difficulty-wrap nodrag"
      data-tone={tone}
      onMouseEnter={openNow}
      onMouseLeave={scheduleClose}
      onFocusCapture={openNow}
      onBlurCapture={(event) => onBlur(event.relatedTarget)}
      onKeyDownCapture={onEscape}
    >
      <button
        type="button"
        data-tone={tone}
        className={cn(
          studioChrome.statusChip,
          'problem-learning-meta__chip problem-learning-meta__chip--difficulty',
          open && 'problem-learning-meta__chip--difficulty-open',
          className,
        )}
        aria-label={`Difficulty ${difficulty}`}
        aria-expanded={open}
        aria-haspopup="dialog"
        tabIndex={0}
        {...(open ? { 'aria-controls': panelId } : {})}
        onClick={() => (pinned ? close() : pinAndFocus())}
      >
        <span
          className={cn(
            studioChrome.statusChipLabel,
            'problem-learning-meta__chip-key font-extrabold',
          )}
          aria-hidden
        >
          Diff
        </span>
        <span className={cn(studioChrome.statusChipValue, 'font-normal')}>{difficulty}</span>
      </button>
      {open &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={panelRef}
            id={panelId}
            role="dialog"
            tabIndex={-1}
            aria-label="Difficulty"
            style={panelStyle}
            className={cn(
              'problem-learning-meta__popover problem-learning-meta__popover--difficulty nodrag nowheel fixed z-[80]',
              !pos && 'invisible',
              pos && 'problem-learning-meta__popover--visible',
            )}
            onMouseEnter={openNow}
            onMouseLeave={scheduleClose}
            onKeyDownCapture={onEscape}
          >
            <DifficultyLadderChart difficulty={difficulty} />
            <div className="problem-learning-meta__complexity-copy">
              <p>{lineOne}</p>
              <p>{lineTwo}</p>
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}

function ComplexityMetaPopover({
  kind,
  value,
  reference,
  className,
}: {
  kind: ComplexityKind;
  value: string;
  reference?: boolean;
  className?: string;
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
    pinAndFocus,
    close,
    scheduleClose,
    onBlur,
    onEscape,
  } = useProblemMetaPopover();
  const label = kind === 'time' ? 'Time' : 'Space';
  const scopedLabel = reference ? `Ref ${label}` : label;
  const [lineOne, lineTwo] = useMemo(() => complexityPopoverLines(kind, value), [kind, value]);
  const growthSeries = useMemo(() => complexityGrowthSeries(value), [value]);

  return (
    <div
      ref={triggerWrapRef}
      className="problem-learning-meta__complexity-wrap nodrag"
      data-complexity-kind={kind}
      onMouseEnter={openNow}
      onMouseLeave={scheduleClose}
      onFocusCapture={openNow}
      onBlurCapture={(event) => onBlur(event.relatedTarget)}
      onKeyDownCapture={onEscape}
    >
      <button
        type="button"
        className={cn(
          studioChrome.statusChip,
          'problem-learning-meta__chip problem-learning-meta__chip--complexity',
          open && 'problem-learning-meta__chip--complexity-open',
          className,
        )}
        aria-label={`${scopedLabel} ${value}`}
        aria-expanded={open}
        aria-haspopup="dialog"
        tabIndex={0}
        {...(open ? { 'aria-controls': panelId } : {})}
        onClick={() => (pinned ? close() : pinAndFocus())}
      >
        <span
          className={cn(
            studioChrome.statusChipLabel,
            'problem-learning-meta__chip-key font-extrabold',
          )}
          aria-hidden
        >
          {label}
        </span>
        <span className={cn(studioChrome.statusChipValue, 'bg-card text-ink')}>
          {reference ? `Ref ${value}` : value}
        </span>
      </button>
      {open &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={panelRef}
            id={panelId}
            role="dialog"
            tabIndex={-1}
            aria-label={reference ? `Reference ${kind} complexity` : `${label} complexity`}
            style={panelStyle}
            className={cn(
              'problem-learning-meta__popover problem-learning-meta__popover--complexity nodrag nowheel fixed z-[80]',
              !pos && 'invisible',
              pos && 'problem-learning-meta__popover--visible',
            )}
            onMouseEnter={openNow}
            onMouseLeave={scheduleClose}
            onKeyDownCapture={onEscape}
          >
            <ComplexityGrowthChart series={growthSeries} label={value} />
            <div className="problem-learning-meta__complexity-copy">
              <p>{lineOne}</p>
              <p>{lineTwo}</p>
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}

type ProblemLearningMetaProps = {
  itemId?: string;
  patterns: readonly PatternRef[];
  referenceApproach?: ReferenceApproach | undefined;
  difficulty: string | undefined;
  time: string | undefined;
  space: string | undefined;
  onPatternClick: ((patternId: string) => void) | null;
  activePatternId: string | null;
  className?: string;
};

export function ProblemLearningMeta(props: ProblemLearningMetaProps) {
  return <ProblemLearningMetaForItem key={props.itemId} {...props} />;
}

function ProblemLearningMetaForItem({
  patterns,
  referenceApproach,
  difficulty,
  time,
  space,
  onPatternClick,
  activePatternId,
  className,
}: ProblemLearningMetaProps) {
  const activeVariant = useSelectedAlternativeVariant();
  const alternativeSelected = !!activeVariant;
  if (!patterns.length && !difficulty && !time && !space && !alternativeSelected) {
    return null;
  }
  const referenceScopeParts = [
    ...(patterns.length ? ['pattern'] : []),
    'walkthrough',
    'example notes',
    ...(time || space ? ['Big-O'] : []),
  ];
  const referenceScope =
    referenceScopeParts.length === 2
      ? referenceScopeParts.join(' and ')
      : `${referenceScopeParts.slice(0, -1).join(', ')}, and ${referenceScopeParts.at(-1)}`;
  const referenceScopeSentence = referenceScope.charAt(0).toUpperCase() + referenceScope.slice(1);

  return (
    <div className={cn('problem-learning-meta', className)} aria-label="Problem learning summary">
      {difficulty ? (
        <DifficultyMetaPopover difficulty={difficulty} className="problem-learning-meta__chip" />
      ) : null}
      {patterns.length > 0 ? (
        <PatternMetaPopover
          patterns={patterns}
          referenceApproach={referenceApproach}
          onPatternClick={onPatternClick}
          activePatternId={activePatternId}
        />
      ) : null}
      {alternativeSelected ? (
        <MethodMetaPopover
          key={`${activeVariant.lang}:${activeVariant.file}`}
          variant={activeVariant}
        />
      ) : null}
      {time ? (
        <ComplexityMetaPopover
          kind="time"
          value={time}
          reference={!!alternativeSelected}
          className="problem-learning-meta__chip"
        />
      ) : null}
      {space ? (
        <ComplexityMetaPopover
          kind="space"
          value={space}
          reference={!!alternativeSelected}
          className="problem-learning-meta__chip"
        />
      ) : null}
      {alternativeSelected ? (
        <span className="problem-learning-meta__scope" aria-live="polite">
          {referenceScopeSentence} describe the reference method.
        </span>
      ) : null}
    </div>
  );
}
