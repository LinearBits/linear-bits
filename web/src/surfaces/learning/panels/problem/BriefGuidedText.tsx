import {
  useMemo,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
} from 'react';
import { cn } from '@/lib/utils/cn';
import { markKey, tokenizeBriefText } from '@/lib/problem/briefGuidedTerms';
import { splitBriefMathExpressions } from '@/lib/problem/briefMathExpressions';
import type { BriefPictographSize } from '@/lib/problem/briefPictographs';
import { BriefGuidedScratchRing } from '@/components/shared/BriefGuidedScratchRing';
import { BriefPictographText, briefTokenContent } from './BriefPictograph';
import './coachHighlights.css';

/** Move focus within the current passage before Tab advances to the next one. */
function focusAdjacentGuidedWord(from: HTMLElement, direction: 1 | -1 | 'first' | 'last'): void {
  const root =
    from.closest('.brief-guided-text') ??
    from.closest('.problem-brief-guided') ??
    from.closest('.algorithm-memory-card') ??
    from.closest('[data-guided="true"]');
  if (!root) return;
  const words = Array.from(root.querySelectorAll<HTMLButtonElement>('button.brief-guided-word'));
  const index = words.indexOf(from as HTMLButtonElement);
  if (index < 0) return;
  const next =
    direction === 'first'
      ? words[0]
      : direction === 'last'
        ? words[words.length - 1]
        : words[index + direction];
  next?.focus();
}

function GuidedWordButton({
  circled,
  coachHighlighted,
  variant,
  phrase,
  mono,
  chip,
  seed,
  stagger,
  title,
  onToggle,
  tabIndex,
  onFocus,
  className,
  children,
}: {
  circled: boolean;
  coachHighlighted?: boolean;
  variant: number;
  phrase?: boolean;
  mono?: boolean;
  chip?: boolean;
  seed?: boolean;
  stagger?: number;
  title: string;
  onToggle: () => void;
  tabIndex?: number;
  onFocus?: () => void;
  className?: string;
  children: ReactNode;
}) {
  const onKeyDown = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
      e.preventDefault();
      focusAdjacentGuidedWord(e.currentTarget, 1);
      return;
    }
    if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
      e.preventDefault();
      focusAdjacentGuidedWord(e.currentTarget, -1);
      return;
    }
    if (e.key === 'Home' || e.key === 'End') {
      e.preventDefault();
      focusAdjacentGuidedWord(e.currentTarget, e.key === 'Home' ? 'first' : 'last');
    }
  };

  const stopCanvas = (e: PointerEvent<HTMLButtonElement> | MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
  };

  return (
    <button
      type="button"
      className={cn(
        'brief-guided-word nodrag nopan',
        mono && 'brief-guided-word--mono',
        chip && 'brief-guided-word--chip',
        phrase && 'brief-guided-word--phrase',
        seed && !circled && 'brief-guided-word--seed',
        circled && 'brief-guided-word--circled',
        coachHighlighted && 'brief-guided-word--coach-highlight',
        className,
      )}
      data-ring-variant={variant % 4}
      style={
        stagger != null && stagger > 0
          ? ({ '--guided-stagger': `${stagger}ms` } as CSSProperties)
          : undefined
      }
      aria-pressed={circled}
      tabIndex={tabIndex}
      onFocus={onFocus}
      aria-description={coachHighlighted ? 'Saved AI Coach highlight' : undefined}
      title={title}
      onPointerDown={stopCanvas}
      onMouseDown={stopCanvas}
      onClick={(e) => {
        e.stopPropagation();
        onToggle();
      }}
      onKeyDown={onKeyDown}
    >
      <span className="brief-guided-word__ink">{children}</span>
      {circled ? <BriefGuidedScratchRing variant={variant} /> : null}
    </button>
  );
}

export function BriefGuidedText({
  text,
  pointIndex,
  guided,
  marks,
  onToggle,
  className,
  pictographSize = 'md',
  mono = false,
  asChip = false,
  chipIndex = 0,
  seedKeys,
  coachKeys,
}: {
  text: string;
  pointIndex: number;
  guided: boolean;
  marks: ReadonlySet<string>;
  onToggle: (key: string) => void;
  className?: string;
  pictographSize?: BriefPictographSize;
  /** Compact mono style for constraint/bounds chips. */
  mono?: boolean;
  /**
   * When true, treat the whole string as one clickable token (preferred for short
   * bound chips like `n <= 10^5`).
   */
  asChip?: boolean;
  /** Word-index slot for chip marks (`pointIndex:chipIndex`). */
  chipIndex?: number;
  /** Optional set of auto-seeded mark keys — used for soft seed affordance. */
  seedKeys?: ReadonlySet<string>;
  /** Separate saved Coach layer; never changes learner circles. */
  coachKeys?: ReadonlySet<string>;
}) {
  const [focusedWordIndex, setFocusedWordIndex] = useState(0);
  const pointHasCoach = useMemo(
    () => [...(coachKeys ?? [])].some((key) => key.startsWith(`${pointIndex}:`)),
    [coachKeys, pointIndex],
  );
  // Tokens depend only on the text, but a mark toggle re-renders every point of
  // the brief. Only the guided prose path below reads them.
  const tokens = useMemo(
    () => ((guided || pointHasCoach) && !asChip ? tokenizeBriefText(text) : []),
    [asChip, guided, pointHasCoach, text],
  );
  const wordIndexes = useMemo(
    () => tokens.filter((token) => token.kind !== 'gap').map((token) => token.index),
    [tokens],
  );
  const activeWordIndex = wordIndexes.includes(focusedWordIndex)
    ? focusedWordIndex
    : wordIndexes[0];
  const mathSegments = useMemo(
    () => ((guided || pointHasCoach) && !asChip ? splitBriefMathExpressions(text) : []),
    [asChip, guided, pointHasCoach, text],
  );
  const mathTokenIndexes = useMemo(() => {
    const ranges: { start: number; end: number }[] = [];
    let offset = 0;
    for (const segment of mathSegments) {
      if (segment.expression) ranges.push({ start: offset, end: offset + segment.text.length });
      offset += segment.text.length;
    }
    const indexes = new Set<number>();
    offset = 0;
    tokens.forEach((token, index) => {
      if (
        ranges.some((range) => offset >= range.start && offset + token.text.length <= range.end)
      ) {
        indexes.add(index);
      }
      offset += token.text.length;
    });
    return indexes;
  }, [mathSegments, tokens]);

  if (!guided) {
    if (asChip) {
      const coachHighlighted = coachKeys?.has(markKey(pointIndex, chipIndex)) ?? false;
      return (
        <span className={className}>
          {coachHighlighted ? (
            <mark className="brief-coach-highlight" title="Saved AI Coach highlight">
              <code>{text}</code>
            </mark>
          ) : (
            <code>{text}</code>
          )}
        </span>
      );
    }
    if (pointHasCoach) {
      return (
        <p className={className} data-coach-highlights="true">
          {tokens.map((token, index) => {
            const math = mathTokenIndexes.has(index);
            if (token.kind === 'gap') {
              return (
                <span key={`g-${index}`} className={math ? 'problem-brief-inline-math' : undefined}>
                  <BriefPictographText text={token.text} size={pictographSize} />
                </span>
              );
            }
            const content = briefTokenContent(token.text, pictographSize);
            return coachKeys?.has(markKey(pointIndex, token.index)) ? (
              <mark
                key={`w-${token.index}`}
                className={cn('brief-coach-highlight', math && 'problem-brief-inline-math')}
                title="Saved AI Coach highlight"
              >
                {content}
              </mark>
            ) : (
              <span
                key={`w-${token.index}`}
                className={math ? 'problem-brief-inline-math' : undefined}
              >
                {content}
              </span>
            );
          })}
        </p>
      );
    }
    return (
      <p className={className}>
        <BriefPictographText text={text} size={pictographSize} highlightMath />
      </p>
    );
  }

  if (asChip) {
    const key = markKey(pointIndex, chipIndex);
    const circled = marks.has(key);
    return (
      <GuidedWordButton
        circled={circled}
        coachHighlighted={coachKeys?.has(key) ?? false}
        variant={chipIndex}
        mono
        chip
        seed={seedKeys?.has(key) ?? false}
        stagger={(chipIndex % 5) * 35}
        title={circled ? 'Remove circle' : 'Circle this bound'}
        onToggle={() => onToggle(key)}
        {...(className ? { className } : {})}
      >
        <code>{text}</code>
      </GuidedWordButton>
    );
  }

  return (
    <p className={cn(className, 'brief-guided-text')} data-guided="true">
      {tokens.map((token, i) => {
        const math = mathTokenIndexes.has(i);
        if (token.kind === 'gap') {
          return (
            <span key={`g-${i}`} className={math ? 'problem-brief-inline-math' : undefined}>
              <BriefPictographText text={token.text} size={pictographSize} />
            </span>
          );
        }
        const key = markKey(pointIndex, token.index);
        const circled = marks.has(key);
        return (
          <GuidedWordButton
            key={`w-${token.index}`}
            circled={circled}
            coachHighlighted={coachKeys?.has(key) ?? false}
            variant={token.index}
            phrase={token.kind === 'phrase'}
            mono={mono}
            seed={seedKeys?.has(key) ?? false}
            stagger={(token.index % 6) * 28}
            title={circled ? 'Remove circle' : 'Circle this word'}
            onToggle={() => onToggle(key)}
            tabIndex={activeWordIndex === token.index ? 0 : -1}
            onFocus={() => setFocusedWordIndex(token.index)}
            {...(math ? { className: 'problem-brief-inline-math' } : {})}
          >
            {briefTokenContent(token.text, pictographSize)}
          </GuidedWordButton>
        );
      })}
    </p>
  );
}
