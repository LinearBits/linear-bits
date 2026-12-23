import { useMemo } from 'react';
import { createPortal } from 'react-dom';
import { difficultyPopoverLines } from '@/content/difficultyMeta';
import {
  complexityGrowthSeries,
  complexityPopoverLines,
  type ComplexityKind,
} from '@/lib/quiz/complexityMeta';
import { cn } from '@/lib/utils/cn';
import { codeVariantApproachLabel, type CodeVariant } from '@/domain/learn/codeVariants';
import { MethodGuideContent } from './MethodGuideContent';
import { studioChrome } from '@/shell/studioChrome';
import { ComplexityGrowthChart } from './ComplexityGrowthChart';
import { DifficultyLadderChart } from './DifficultyLadderChart';
import { useSelectedAlternativeVariant } from './useSelectedAlternativeVariant';
import { PatternMetaPopover } from './PatternMetaPopover';
import {
  difficultyChipTone,
  patternRefsForItem,
  useProblemMetaPopover,
  type PatternRef,
  type ReferenceApproach,
} from './useProblemMetaPopover';
import './ProblemLearningMetaMobile.css';

export { patternRefsForItem, type PatternRef };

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
