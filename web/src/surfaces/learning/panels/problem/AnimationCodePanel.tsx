import { useEffect, useMemo, useRef } from 'react';
import { isPrimaryChainVariant, type CodeVariant } from '@/domain/learn/codeVariants';
import {
  DEFAULT_PROGRAMMING_LANGUAGE,
  normalizeProgrammingLanguage,
} from '@/lib/programmingLanguage';
import { useReducedMotion } from '@/lib/utils/useReducedMotion';
import { useAccountQuery } from '@/platform/api/query/accountQuery';
import { ContentReactionBar } from '@/surfaces/learning/reactions/ContentReactionBar';
import { toCodeLines } from './animationCodeLines';
import {
  animationAutoFocusQuery,
  entryLineFor,
  focusLineForMove,
  type FocusMove,
} from './animationCodeFocus';

/**
 * The solution the replay is walking, in one language.
 *
 * Two constraints, in this order:
 *
 * 1. It must be the approach the frames were recorded from. A problem's
 *    alternates are different algorithms (binary search ships a half-open
 *    lower-bound variant), so the reference replay shows only the **primary**
 *    chain, and an alternate's replay (`approachId`) only that alternate —
 *    anything else would narrate one algorithm over the source of another.
 * 2. Then the replay's selected language — falling back to the first available
 *    port of that approach when the language has no port.
 */
export function pickReplayVariant(
  variants: readonly CodeVariant[],
  preferred = DEFAULT_PROGRAMMING_LANGUAGE,
  approachId?: string,
): CodeVariant | null {
  const usable = variants.filter((variant) => variant.text.trim().length > 0);
  const primary = usable.filter((variant) =>
    approachId
      ? !isPrimaryChainVariant(variant) && variant.approachId === approachId
      : isPrimaryChainVariant(variant),
  );
  if (primary.length === 0) return null;
  // Some plugins also ship a TypeScript reference; the studio teaches Go, Java
  // and Python, so the replay stays inside that set.
  const supported = primary.filter(
    (variant) => normalizeProgrammingLanguage(variant.lang) !== null,
  );
  const pool = supported.length > 0 ? supported : primary;
  const inPreferred = pool.find(
    (variant) => normalizeProgrammingLanguage(variant.lang) === preferred,
  );
  return inPreferred ?? pool[0] ?? null;
}

export function replayFileLabel(variant: CodeVariant): string {
  if (variant.file?.trim()) return variant.file.trim();
  const lang = normalizeProgrammingLanguage(variant.lang);
  if (lang === 'java') return 'Solution.java';
  if (lang === 'python') return 'solution.py';
  if (lang === 'go') return 'solution.go';
  return 'solution';
}

export function AnimationCodePanel({
  animationId,
  variant,
  move,
  atStart = false,
  methodLabel,
}: {
  animationId: string;
  variant: CodeVariant;
  /** The step on screen. Its type — and sometimes its caption — pick the line. */
  move: FocusMove | undefined;
  /** The replay is on its first step: light the walk in from the function header. */
  atStart?: boolean;
  methodLabel?: string;
}) {
  // The generated focus table loads after first paint; until its shard lands
  // only hand-authored mappings light a line.
  const { data: autoFocus } = useAccountQuery(animationAutoFocusQuery(animationId));
  const lang = normalizeProgrammingLanguage(variant.lang) ?? variant.lang ?? 'go';
  const file = replayFileLabel(variant);
  const lines = useMemo(() => toCodeLines(variant.text, lang), [variant.text, lang]);
  const activeLine = useMemo(
    () =>
      focusLineForMove(
        animationId,
        move,
        lines.map((line) => line.text),
        autoFocus,
      ),
    [animationId, move, lines, autoFocus],
  );
  const entryLine = useMemo(
    () =>
      atStart
        ? entryLineFor(
            lines.map((line) => line.text),
            activeLine,
          )
        : null,
    [atStart, lines, activeLine],
  );
  // The line the scroll keeps in view: the header on the first step, so the
  // replay opens at the top of the function, then the statement running.
  const anchorLine = entryLine ?? activeLine;

  const scrollRef = useRef<HTMLDivElement>(null);
  const reducedMotion = useReducedMotion();

  useEffect(() => {
    if (anchorLine === null) return;
    const host = scrollRef.current;
    const row = host?.querySelector<HTMLElement>(`[data-line="${anchorLine}"]`);
    if (!host || !row) return;
    // Only pull the line into view when it is actually out of it — an
    // unconditional scroll fights the reader on a snippet that already fits.
    const top = row.offsetTop;
    const bottom = top + row.offsetHeight;
    if (top >= host.scrollTop && bottom <= host.scrollTop + host.clientHeight) return;
    host.scrollTo({
      top:
        anchorLine === entryLine
          ? Math.max(0, top - row.offsetHeight)
          : Math.max(0, top - host.clientHeight / 2 + row.offsetHeight / 2),
      behavior: reducedMotion ? 'auto' : 'smooth',
    });
  }, [anchorLine, entryLine, reducedMotion]);

  return (
    <div className="anim-code">
      <div className="anim-code__head">
        <span className="anim-code__method">{methodLabel ?? 'Reference method'}</span>
        <span className="anim-code__file">{file}</span>
      </div>
      <div
        ref={scrollRef}
        className="anim-code__scroll"
        tabIndex={0}
        role="group"
        aria-label={
          methodLabel
            ? `${file} — ${methodLabel.toLowerCase()} source`
            : `${file} — reference solution source`
        }
        data-testid="animation-code"
      >
        <code className="anim-code__body">
          {lines.map((line, i) => (
            <span
              key={i}
              className="anim-code__line"
              data-line={i}
              data-active={i === activeLine ? '' : undefined}
              data-entry={
                entryLine !== null &&
                (activeLine === null ? i === entryLine : i >= entryLine && i < activeLine)
                  ? ''
                  : undefined
              }
              {...(i === activeLine ? { 'aria-current': 'step' as const } : {})}
            >
              <span className="anim-code__text">
                {line.runs.map((run, k) => (
                  <span key={k} className={`tal-syn-${run.syn}`}>
                    {run.text}
                  </span>
                ))}
              </span>
            </span>
          ))}
        </code>
      </div>
      <div className="anim-code__foot">
        <div className="anim-code__reactions">
          <ContentReactionBar
            entityType="animation"
            entityId={animationId}
            variant="compact"
            label="React to this animation"
          />
        </div>
      </div>
    </div>
  );
}
