/**
 * Shared editor chrome for TypeAlong surfaces — autofocus, caret follow-scroll
 * ({@link followCaret}), and mistake shake. Motion respects {@link motionStill}
 * (OS reduced-motion OR the learner's Still toggle) so both Pane and Surface
 * share one source of truth.
 */
import { useCallback, useEffect, useRef, type RefObject } from 'react';
import type { TaSession } from '@/store/typealong/typeAlongSession';
import { followCaret, resetFollowTail } from './typeAlongCaretFollow';

/**
 * When to take focus back. Restart rebuilds a byte-identical target, so this
 * also keys on the reset counter (mid-run restart), the started flag (a scored
 * restart flips it true→false), the run's lines (a start part-way) and the line
 * picker opening or closing.
 */
export function typeAlongAutofocusKey(session: TaSession): string {
  const { range } = session;
  return [
    session.target,
    session.runAcc.resets,
    session.runAcc.startedAt != null ? 1 : 0,
    range ? `${range.from}-${range.to}` : '',
    session.pick !== null ? 1 : 0,
  ].join('\0');
}

export function useTypeAlongEditorChrome({
  surfaceRef,
  linesRef,
  cursor,
  errorTick,
  done = false,
  still,
  autofocusKey,
  autoActivate = true,
  onAutofocus,
}: {
  surfaceRef: RefObject<HTMLDivElement | null>;
  linesRef: RefObject<HTMLDivElement | null>;
  cursor: number;
  errorTick: number;
  /** The run finished: stop following and drop the tail room. */
  done?: boolean;
  /** True when shake / smooth scroll should be suppressed. */
  still: boolean;
  /** When this changes, focus the surface (fresh problem / restart). */
  autofocusKey: unknown;
  /** Keep passive lesson embeds from stealing focus and scrolling on first render. */
  autoActivate?: boolean;
  /** Optional side effects when autofocus runs (e.g. clear safety-net state). */
  onAutofocus?: () => void;
}): { focus: () => void } {
  useEffect(() => {
    if (!autoActivate) return;
    surfaceRef.current?.focus({ preventScroll: true });
    onAutofocus?.();
    // onAutofocus is intentionally tied to autofocusKey, not its identity.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autofocusKey, surfaceRef, autoActivate]);

  // Follow the caret: the active line rides a reading band of its scrollport,
  // with tail room near the end so the last rows rise instead of pinning to
  // the bottom edge.
  const previousCursorRef = useRef(cursor);
  useEffect(() => {
    const previous = previousCursorRef.current;
    previousCursorRef.current = cursor;
    // A restart or a finished run gives the tail room back.
    if (done || cursor < previous) resetFollowTail(linesRef.current);
    if (!autoActivate || done) return;
    const behavior = still ? 'auto' : 'smooth';
    const frame = requestAnimationFrame(() => {
      const surface = surfaceRef.current;
      if (surface) followCaret(surface, linesRef.current, behavior);
    });
    return () => cancelAnimationFrame(frame);
  }, [cursor, done, still, surfaceRef, linesRef, autoActivate]);

  // Shake on a wrong key (skipped when motion is stilled).
  useEffect(() => {
    if (errorTick === 0 || still) return;
    linesRef.current?.animate?.(
      [
        { transform: 'translateX(0)' },
        { transform: 'translateX(-5px)' },
        { transform: 'translateX(5px)' },
        { transform: 'translateX(0)' },
      ],
      { duration: 170, easing: 'ease-in-out' },
    );
  }, [errorTick, still, linesRef]);

  const focus = useCallback(() => surfaceRef.current?.focus({ preventScroll: true }), [surfaceRef]);
  return { focus };
}
